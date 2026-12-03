#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <objc/message.h>
#import <dlfcn.h>

typedef void *(*IndigoMouseFn)(const CGPoint *p0, const CGPoint *p1, CGSize size, uint32_t target, uint32_t eventType, uint32_t direction);
typedef void *(*IndigoButtonFn)(uint32_t keyCode, uint32_t op, uint32_t target);
typedef void *(*IndigoKeyboardFn)(uint32_t keyCode, uint32_t op);

static IndigoMouseFn gMouseFn = NULL;
static IndigoButtonFn gButtonFn = NULL;
static IndigoKeyboardFn gKeyboardFn = NULL;
static Class gSimServiceContextClass = Nil;
static Class gHIDClientClass = Nil;
static NSMutableDictionary<NSString *, id> *gClients = nil;

static BOOL loadFrameworks(void) {
  if (gSimServiceContextClass && gHIDClientClass && gMouseFn && gButtonFn) return YES;
  void *core = dlopen("/Library/Developer/PrivateFrameworks/CoreSimulator.framework/CoreSimulator", RTLD_NOW);
  void *simkit = dlopen("/Applications/Xcode.app/Contents/SharedFrameworks/SimulatorKit.framework/SimulatorKit", RTLD_NOW);
  if (!core || !simkit) {
    // Try active developer dir
    NSTask *task = [[NSTask alloc] init];
    task.launchPath = @"/usr/bin/xcode-select";
    task.arguments = @[@"-p"];
    NSPipe *pipe = [NSPipe pipe];
    task.standardOutput = pipe;
    @try {
      [task launch];
      [task waitUntilExit];
      NSData *d = [[pipe fileHandleForReading] readDataToEndOfFile];
      NSString *devDir = [[[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding] stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
      if (devDir.length > 0 && !simkit) {
        NSString *p = [[devDir stringByDeletingLastPathComponent] stringByAppendingPathComponent:@"SharedFrameworks/SimulatorKit.framework/SimulatorKit"];
        simkit = dlopen(p.UTF8String, RTLD_NOW);
      }
    } @catch (NSException *ex) {}
  }
  if (!core || !simkit) return NO;
  gSimServiceContextClass = NSClassFromString(@"SimServiceContext");
  gHIDClientClass = NSClassFromString(@"SimulatorKit.SimDeviceLegacyHIDClient");
  if (!gHIDClientClass) gHIDClientClass = NSClassFromString(@"SimDeviceLegacyHIDClient");
  gMouseFn = (IndigoMouseFn)dlsym(simkit, "IndigoHIDMessageForMouseNSEvent");
  gButtonFn = (IndigoButtonFn)dlsym(simkit, "IndigoHIDMessageForButton");
  gKeyboardFn = (IndigoKeyboardFn)dlsym(simkit, "IndigoHIDMessageForKeyboardArbitrary");
  return (gSimServiceContextClass && gHIDClientClass && gMouseFn && gButtonFn);
}

static NSString *gDevDir = nil;

static NSString *activeDeveloperDir(void) {
  if (gDevDir.length > 0) return gDevDir;
  NSTask *task = [[NSTask alloc] init];
  task.launchPath = @"/usr/bin/xcode-select";
  task.arguments = @[@"-p"];
  NSPipe *pipe = [NSPipe pipe];
  task.standardOutput = pipe;
  @try {
    [task launch];
    [task waitUntilExit];
    NSData *d = [[pipe fileHandleForReading] readDataToEndOfFile];
    NSString *s = [[[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding] stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (s.length > 0) gDevDir = s;
  } @catch (NSException *ex) {}
  if (!gDevDir.length) gDevDir = @"/Applications/Xcode.app/Contents/Developer";
  return gDevDir;
}

static id findDevice(NSString *udid, NSError **outErr) {
  NSError *err = nil;
  NSString *devDir = activeDeveloperDir();
  id (*sharedFn)(id, SEL, NSString *, NSError **) = (void *)objc_msgSend;
  id ctx = sharedFn(gSimServiceContextClass, sel_registerName("sharedServiceContextForDeveloperDir:error:"), devDir, &err);
  if (!ctx) {
    if (outErr) *outErr = err;
    return nil;
  }
  id set = ((id (*)(id, SEL, NSError **))objc_msgSend)(ctx, sel_registerName("defaultDeviceSetWithError:"), &err);
  if (!set) {
    if (outErr) *outErr = err;
    return nil;
  }
  NSArray *devices = ((id (*)(id, SEL))objc_msgSend)(set, sel_registerName("devices"));
  id bootedFallback = nil;
  for (id dev in devices) {
    NSUUID *devUUID = ((id (*)(id, SEL))objc_msgSend)(dev, sel_registerName("UDID"));
    NSString *uuidStr = devUUID.UUIDString;
    NSUInteger state = ((NSUInteger (*)(id, SEL))objc_msgSend)(dev, sel_registerName("state"));
    if (udid.length > 0 && ![udid isEqualToString:@"booted"] && [uuidStr.lowercaseString isEqualToString:udid.lowercaseString]) {
      return dev;
    }
    if (state == 3 && !bootedFallback) { // 3 == Booted
      bootedFallback = dev;
    }
  }
  return bootedFallback;
}

static id clientForUdid(NSString *udid, NSError **outErr) {
  if (!gClients) gClients = [NSMutableDictionary dictionary];
  NSString *key = udid.length ? udid.lowercaseString : @"booted";
  id cached = gClients[key];
  if (cached) return cached;
  id dev = findDevice(udid, outErr);
  if (!dev) return nil;
  NSError *err = nil;
  id client = ((id (*)(id, SEL, id, NSError **))objc_msgSend)([gHIDClientClass alloc], sel_registerName("initWithDevice:error:"), dev, &err);
  if (!client) {
    if (outErr) *outErr = err;
    return nil;
  }
  gClients[key] = client;
  return client;
}

static BOOL sendMessageSync(id client, void *msg, NSError **outErr) {
  if (!client || !msg) return NO;
  dispatch_semaphore_t sem = dispatch_semaphore_create(0);
  __block NSError *sendErr = nil;
  void (^completion)(NSError *) = ^(NSError *e) {
    sendErr = e;
    dispatch_semaphore_signal(sem);
  };
  ((void (*)(id, SEL, void *, BOOL, dispatch_queue_t, id))objc_msgSend)(
    client,
    sel_registerName("sendWithMessage:freeWhenDone:completionQueue:completion:"),
    msg,
    YES,
    dispatch_get_global_queue(QOS_CLASS_USER_INTERACTIVE, 0),
    completion
  );
  dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(3 * NSEC_PER_SEC)));
  if (sendErr) {
    if (outErr) *outErr = sendErr;
    return NO;
  }
  return YES;
}

static void writeJson(NSDictionary *dict) {
  NSData *data = [NSJSONSerialization dataWithJSONObject:dict options:0 error:nil];
  if (data) {
    fwrite(data.bytes, 1, data.length, stdout);
    fwrite("\n", 1, 1, stdout);
    fflush(stdout);
  }
}

static void handleCommand(NSDictionary *cmd) {
  NSString *action = cmd[@"action"];
  NSString *udid = cmd[@"udid"] ?: @"booted";
  NSString *reqId = cmd[@"id"] ?: @"";
  NSError *err = nil;

  if ([action isEqualToString:@"reset"]) {
    [gClients removeAllObjects];
    writeJson(@{@"id": reqId, @"ok": @YES});
    return;
  }

  id client = clientForUdid(udid, &err);
  if (!client) {
    writeJson(@{@"id": reqId, @"ok": @NO, @"error": err.localizedDescription ?: @"Appareil simulateur introuvable ou non démarré."});
    return;
  }

  const uint32_t kTouchTarget = 0x32;
  const uint32_t kTouchEdgeNone = 5; // > 4 sets 0x40000 touch flag without edge bits
  const CGSize unitSize = CGSizeMake(1.0, 1.0);

  if ([action isEqualToString:@"tap"]) {
    CGPoint pt = CGPointMake([cmd[@"x"] doubleValue], [cmd[@"y"] doubleValue]);
    void *down = gMouseFn(&pt, NULL, unitSize, kTouchTarget, 1, kTouchEdgeNone);
    BOOL ok1 = sendMessageSync(client, down, &err);
    usleep(55000);
    void *up = gMouseFn(&pt, NULL, unitSize, kTouchTarget, 2, kTouchEdgeNone);
    BOOL ok2 = sendMessageSync(client, up, &err);
    if (!ok1 || !ok2) [gClients removeObjectForKey:udid.length ? udid.lowercaseString : @"booted"];
    writeJson(@{@"id": reqId, @"ok": @(ok1 && ok2), @"error": err.localizedDescription ?: @""});
    return;
  }

  if ([action isEqualToString:@"touch"]) {
    NSString *phase = cmd[@"phase"] ?: @"down";
    CGPoint pt = CGPointMake([cmd[@"x"] doubleValue], [cmd[@"y"] doubleValue]);
    uint32_t evType = [phase isEqualToString:@"down"] ? 1 : ([phase isEqualToString:@"move"] ? 6 : 2);
    void *msg = gMouseFn(&pt, NULL, unitSize, kTouchTarget, evType, kTouchEdgeNone);
    if (!msg && evType == 6) {
      writeJson(@{@"id": reqId, @"ok": @YES, @"error": @""});
      return;
    }
    BOOL ok = sendMessageSync(client, msg, &err);
    if (!ok) [gClients removeObjectForKey:udid.length ? udid.lowercaseString : @"booted"];
    writeJson(@{@"id": reqId, @"ok": @(ok), @"error": err.localizedDescription ?: @""});
    return;
  }

  if ([action isEqualToString:@"swipe"]) {
    double x1 = [cmd[@"x1"] doubleValue], y1 = [cmd[@"y1"] doubleValue];
    double x2 = [cmd[@"x2"] doubleValue], y2 = [cmd[@"y2"] doubleValue];
    int steps = MAX(4, MIN(30, [cmd[@"steps"] intValue] ?: 12));
    int durationMs = MAX(100, MIN(1200, [cmd[@"durationMs"] intValue] ?: 280));
    CGPoint pStart = CGPointMake(x1, y1);
    BOOL ok = sendMessageSync(client, gMouseFn(&pStart, NULL, unitSize, kTouchTarget, 1, kTouchEdgeNone), &err);
    for (int i = 1; i <= steps && ok; i++) {
      usleep((useconds_t)MAX(18000, (durationMs * 1000) / steps));
      double t = (double)i / (double)steps;
      CGPoint p = CGPointMake(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      void *m = gMouseFn(&p, NULL, unitSize, kTouchTarget, 6, kTouchEdgeNone);
      if (m) ok = sendMessageSync(client, m, &err);
    }
    usleep(18000);
    CGPoint pEnd = CGPointMake(x2, y2);
    ok = ok && sendMessageSync(client, gMouseFn(&pEnd, NULL, unitSize, kTouchTarget, 2, kTouchEdgeNone), &err);
    if (!ok) [gClients removeObjectForKey:udid.length ? udid.lowercaseString : @"booted"];
    writeJson(@{@"id": reqId, @"ok": @(ok), @"error": err.localizedDescription ?: @""});
    return;
  }

  if ([action isEqualToString:@"button"]) {
    NSString *btn = cmd[@"button"] ?: @"home";
    // IndigoButtonEventSource: 0 = Home, 1 = Lock, 2 = VolumeUp, 3 = VolumeDown, 4 = Ringer, 5 = Side, 0x20000 = Siri
    uint32_t code = 0; // Home
    if ([btn isEqualToString:@"lock"]) code = 1;
    else if ([btn isEqualToString:@"volume_up"]) code = 2;
    else if ([btn isEqualToString:@"volume_down"]) code = 3;
    else if ([btn isEqualToString:@"side"]) code = 1;
    else if ([btn isEqualToString:@"siri"]) code = 0x20000;
    const uint32_t kHardwareTarget = 1;
    BOOL ok1 = sendMessageSync(client, gButtonFn(code, 1, kHardwareTarget), &err);
    usleep(60000);
    BOOL ok2 = sendMessageSync(client, gButtonFn(code, 2, kHardwareTarget), &err);
    if (!ok1 || !ok2) [gClients removeObjectForKey:udid.length ? udid.lowercaseString : @"booted"];
    writeJson(@{@"id": reqId, @"ok": @(ok1 && ok2), @"error": err.localizedDescription ?: @""});
    return;
  }

  if ([action isEqualToString:@"paste"] && gKeyboardFn) {
    // Left Command (0xE3) + V (0x19)
    BOOL ok = sendMessageSync(client, gKeyboardFn(0xE3, 1), &err);
    usleep(25000);
    if (ok) ok = sendMessageSync(client, gKeyboardFn(0x19, 1), &err);
    usleep(25000);
    if (ok) ok = sendMessageSync(client, gKeyboardFn(0x19, 2), &err);
    usleep(25000);
    if (ok) ok = sendMessageSync(client, gKeyboardFn(0xE3, 2), &err);
    writeJson(@{@"id": reqId, @"ok": @(ok), @"error": err.localizedDescription ?: @""});
    return;
  }

  if ([action isEqualToString:@"key"] && gKeyboardFn) {
    uint32_t usage = (uint32_t)[cmd[@"usage"] unsignedIntValue];
    BOOL ok1 = sendMessageSync(client, gKeyboardFn(usage, 1), &err);
    usleep(20000);
    BOOL ok2 = sendMessageSync(client, gKeyboardFn(usage, 2), &err);
    writeJson(@{@"id": reqId, @"ok": @(ok1 && ok2), @"error": err.localizedDescription ?: @""});
    return;
  }

  writeJson(@{@"id": reqId, @"ok": @NO, @"error": @"Action inconnue"});
}

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (!loadFrameworks()) {
      writeJson(@{@"ready": @NO, @"error": @"Impossible de charger CoreSimulator/SimulatorKit"});
      return 1;
    }
    writeJson(@{@"ready": @YES});
    char line[16384];
    while (fgets(line, sizeof(line), stdin)) {
      @autoreleasepool {
        NSData *data = [NSData dataWithBytes:line length:strlen(line)];
        NSDictionary *obj = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if ([obj isKindOfClass:[NSDictionary class]]) {
          handleCommand(obj);
        }
      }
    }
  }
  return 0;
}
