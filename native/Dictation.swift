import Foundation
import Speech
import AVFoundation
import Darwin

func send(_ type: String, _ value: String) {
    let payload = ["type": type, "value": value]
    if let data = try? JSONSerialization.data(withJSONObject: payload), let line = String(data: data, encoding: .utf8) { print(line); fflush(stdout) }
}
if CommandLine.arguments.contains("--probe") {
    let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "fr-FR"))
    send("probe", recognizer?.supportsOnDeviceRecognition == true ? "available" : "unavailable")
    exit(0)
}
let engine = AVAudioEngine()
var request: SFSpeechAudioBufferRecognitionRequest?
var task: SFSpeechRecognitionTask?
var finishing = false
func finish() {
    guard !finishing else { return }; finishing = true
    if engine.isRunning { engine.stop(); engine.inputNode.removeTap(onBus: 0) }
    request?.endAudio()
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { task?.cancel(); exit(0) }
}
signal(SIGTERM, SIG_IGN); signal(SIGINT, SIG_IGN)
let sigterm = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
sigterm.setEventHandler { finish() }; sigterm.resume()
let sigint = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
sigint.setEventHandler { finish() }; sigint.resume()
func begin() {
    let locale = Locale(identifier: CommandLine.arguments.dropFirst().first ?? "fr-FR")
    guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable, recognizer.supportsOnDeviceRecognition else { send("error", "La dictée locale n’est pas disponible pour cette langue sur ce Mac."); exit(1) }
    let audioRequest = SFSpeechAudioBufferRecognitionRequest(); audioRequest.requiresOnDeviceRecognition = true; audioRequest.shouldReportPartialResults = true; request = audioRequest
    let node = engine.inputNode; let format = node.outputFormat(forBus: 0)
    guard format.sampleRate > 0 && format.channelCount > 0 else { send("error", "Aucun microphone disponible."); exit(1) }
    node.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in audioRequest.append(buffer) }
    task = recognizer.recognitionTask(with: audioRequest) { result, error in
        if let result { send("text", result.bestTranscription.formattedString); if result.isFinal { finish() } }
        if let error, !finishing { send("error", error.localizedDescription); finish() }
    }
    do { engine.prepare(); try engine.start(); send("status", "listening") } catch { send("error", error.localizedDescription); finish() }
}
SFSpeechRecognizer.requestAuthorization { status in
    guard status == .authorized else { send("error", "Autorisez la reconnaissance vocale dans Réglages Système."); exit(1) }
    AVCaptureDevice.requestAccess(for: .audio) { granted in
        guard granted else { send("error", "Autorisez le microphone dans Réglages Système."); exit(1) }
        DispatchQueue.main.async { begin() }
    }
}
RunLoop.main.run()
