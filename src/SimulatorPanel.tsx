import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  Home,
  Keyboard,
  Loader2,
  Maximize2,
  Play,
  RotateCw,
  Scan,
  Smartphone,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

type SimDevice = { udid: string; name: string; runtime: string; state: string; isBooted: boolean };
type CursorEvent = { x: number; y: number; label: string; tap: boolean; at: number };
type ZoomMode = 'fit' | 'actual' | 'custom';
type OpenMenu = '' | 'edit' | 'device' | 'view' | 'picker';

export function SimulatorPanel({ projectId }: { projectId: string }) {
  const [devices, setDevices] = useState<SimDevice[]>([]);
  const [selectedUdid, setSelectedUdid] = useState('');
  const [frame, setFrame] = useState('');
  const [landscape, setLandscape] = useState(false);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState(false);
  const [toast, setToast] = useState('');
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit');
  const [zoom, setZoom] = useState(1);
  const [appearance, setAppearance] = useState<'light' | 'dark'>('light');
  const [openMenu, setOpenMenu] = useState<OpenMenu>('');
  const [showType, setShowType] = useState(false);
  const [typeText, setTypeText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [cursor, setCursor] = useState<CursorEvent | null>(null);
  const [frameError, setFrameError] = useState('');

  const screenRef = useRef<HTMLDivElement>(null);
  const activeUdidRef = useRef('');
  const frameBusyRef = useRef(false);
  const pointerDownRef = useRef(false);
  const lastMoveAtRef = useRef(0);
  const wheelTimerRef = useRef<any>(null);
  const wheelAccRef = useRef({ dx: 0, dy: 0, x: 0.5, y: 0.5 });
  const toastTimerRef = useRef<any>(null);
  const captureFailuresRef = useRef(0);

  const flashToast = (msg: string, ms = 3200) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (ms > 0) toastTimerRef.current = setTimeout(() => setToast(''), ms);
  };

  const captureOnce = async (udidOverride?: string) => {
    const target = udidOverride || activeUdidRef.current;
    if (!target || frameBusyRef.current) return null;
    frameBusyRef.current = true;
    try {
      const res = await window.aven.simFrame(target);
      if (res?.dataUrl && activeUdidRef.current === target) {
        setFrame(res.dataUrl);
        setLoading(false);
        captureFailuresRef.current = 0;
        setFrameError('');
        return true;
      }
      if (activeUdidRef.current === target) throw Error('Capture vide');
      return null;
    } catch (e: any) {
      if (activeUdidRef.current !== target) return null;
      captureFailuresRef.current++;
      if (captureFailuresRef.current >= 3) {
        setLoading(false);
        setFrameError('Le simulateur ne transmet plus son écran. Vérifiez qu’il est démarré, puis réessayez.');
      }
      return false;
    } finally {
      frameBusyRef.current = false;
    }
  };

  const syncAppearance = async (udid: string) => {
    if (!udid) return;
    try {
      const mode = await window.aven.simGetAppearance(udid);
      if (mode === 'dark' || mode === 'light') setAppearance(mode);
    } catch {}
  };

  const loadDevices = async () => {
    try {
      const list: SimDevice[] = await window.aven.simList();
      setDevices(list);
      const booted = list.find(d => d.isBooted);
      const next = selectedUdid && list.some(d => d.udid === selectedUdid) ? selectedUdid : booted?.udid || list[0]?.udid || '';
      setSelectedUdid(next);
      activeUdidRef.current = next;
      if (next && !list.find(d => d.udid === next)?.isBooted) {
        flashToast('Démarrage du simulateur iOS…', 0);
        await window.aven.simBoot(next);
        const updated: SimDevice[] = await window.aven.simList();
        setDevices(updated);
        setToast('');
      }
      if (next) {
        await syncAppearance(next);
        captureOnce(next);
      }
    } catch (e: any) {
      flashToast(e.message || String(e), 5000);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDevices();
    const off = window.aven.on('simulator:cursor', (ev: CursorEvent) => {
      setCursor(ev);
      setTimeout(() => captureOnce(), 260);
    });
    const closeMenus = () => setOpenMenu('');
    window.addEventListener('pointerdown', closeMenus);
    return () => {
      off();
      window.removeEventListener('pointerdown', closeMenus);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!cursor) return;
    const t = setTimeout(() => setCursor(null), 2000);
    return () => clearTimeout(t);
  }, [cursor?.at]);

  useEffect(() => {
    activeUdidRef.current = selectedUdid;
    if (!selectedUdid) return;
    let alive = true;
    captureFailuresRef.current = 0;
    setFrameError('');
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (!alive) return;
      if (document.hidden) { timer = setTimeout(tick, 1500); return; }
      const result = await captureOnce(selectedUdid);
      if (!alive) return;
      const delay = result === false ? Math.min(5000, 500 * 2 ** Math.min(captureFailuresRef.current, 3)) : 100;
      timer = setTimeout(tick, delay);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [selectedUdid]);

  const currentDevice = devices.find(d => d.udid === selectedUdid);

  const normalizedPoint = (clientX: number, clientY: number) => {
    const rect = screenRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.max(0.005, Math.min(0.995, (clientX - rect.left) / rect.width)),
      y: Math.max(0.005, Math.min(0.995, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !selectedUdid) return;
    const pt = normalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerDownRef.current = true;
    setDragging(true);
    lastMoveAtRef.current = performance.now();
    window.aven.simTouch({ udid: selectedUdid, phase: 'down', x: pt.x, y: pt.y }).catch((e: Error) => flashToast(e.message || 'Interaction impossible', 4000));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current || !selectedUdid) return;
    const now = performance.now();
    if (now - lastMoveAtRef.current < 22) return;
    lastMoveAtRef.current = now;
    const pt = normalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    window.aven.simTouch({ udid: selectedUdid, phase: 'move', x: pt.x, y: pt.y }).catch(() => {});
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current || !selectedUdid) return;
    pointerDownRef.current = false;
    setDragging(false);
    const pt = normalizedPoint(e.clientX, e.clientY);
    if (pt) {
      window.aven
        .simTouch({ udid: selectedUdid, phase: 'up', x: pt.x, y: pt.y })
        .then(() => {
          setTimeout(() => captureOnce(), 110);
          setTimeout(() => captureOnce(), 320);
        })
        .catch((e: Error) => flashToast(e.message || 'Interaction impossible', 4000));
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!selectedUdid) return;
    const pt = normalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    wheelAccRef.current.dx += e.deltaX;
    wheelAccRef.current.dy += e.deltaY;
    wheelAccRef.current.x = pt.x;
    wheelAccRef.current.y = pt.y;
    if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = setTimeout(() => {
      const { dx, dy, x, y } = wheelAccRef.current;
      wheelAccRef.current = { dx: 0, dy: 0, x: 0.5, y: 0.5 };
      if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      const moveX = Math.max(-0.45, Math.min(0.45, -dx / 550));
      const moveY = Math.max(-0.45, Math.min(0.45, -dy / 550));
      window.aven
        .simSwipe({
          udid: selectedUdid,
          x1: x,
          y1: y,
          x2: Math.max(0.05, Math.min(0.95, x + moveX)),
          y2: Math.max(0.05, Math.min(0.95, y + moveY)),
          durationMs: 220,
        })
        .then(() => setTimeout(() => captureOnce(), 180))
        .catch((e: Error) => flashToast(e.message || 'Défilement impossible', 4000));
    }, 65);
  };

  const handleToggleAppearance = async () => {
    const next: 'light' | 'dark' = appearance === 'dark' ? 'light' : 'dark';
    setAppearance(next);
    try {
      await window.aven.simAppearance({ udid: selectedUdid || 'booted', mode: next });
      setTimeout(() => captureOnce(), 180);
    } catch (e: any) {
      flashToast(e.message || String(e), 4000);
    }
  };

  const handleBuildRun = async () => {
    if (building) return;
    setBuilding(true);
    flashToast('Compilation Xcode en cours…', 0);
    try {
      const r = await window.aven.simBuildRun({ udid: selectedUdid || 'booted', projectId });
      flashToast(`Lancé : ${r.scheme}`, 3200);
      setTimeout(() => captureOnce(), 400);
    } catch (e: any) {
      flashToast(e.message || String(e), 6000);
    } finally {
      setBuilding(false);
    }
  };

  const handleSwitchDevice = async (udid: string) => {
    setOpenMenu('');
    activeUdidRef.current = udid;
    setFrame('');
    setSelectedUdid(udid);
    const dev = devices.find(d => d.udid === udid);
    if (dev && !dev.isBooted) {
      flashToast(`Démarrage de ${dev.name}…`, 0);
      try {
        const updated = await window.aven.simBoot(udid);
        setDevices(updated);
        setToast('');
      } catch (e: any) {
        flashToast(e.message || String(e), 4500);
      }
    }
    await syncAppearance(udid);
    captureOnce(udid);
  };

  const handleCopyScreenshot = async () => {
    try {
      await window.aven.simCopyScreenshot(selectedUdid || 'booted');
      flashToast('Capture copiée dans le presse-papiers', 2200);
    } catch {
      if (frame) {
        const a = document.createElement('a');
        a.href = frame;
        a.download = `aven-ios-${Date.now()}.jpg`;
        a.click();
      }
    }
  };

  const handleHome = async () => {
    await window.aven.simHome(selectedUdid || 'booted').catch((e: Error) => flashToast(e.message || 'Action impossible', 4000));
    setTimeout(() => captureOnce(), 180);
    setTimeout(() => captureOnce(), 450);
  };

  const handleHardwareButton = async (button: 'lock' | 'volume_up' | 'volume_down') => {
    await window.aven.simButton({ udid: selectedUdid || 'booted', button }).catch((e: Error) => flashToast(e.message || 'Action impossible', 4000));
    setTimeout(() => captureOnce(), 220);
  };

  const handleRotate = async () => {
    const res = await window.aven.simRotate().catch(() => ({ ok: false }));
    if (res?.ok) {
      setTimeout(() => captureOnce(), 350);
    } else {
      flashToast('Ouvrez Simulator.app en arrière-plan pour la rotation matérielle', 3000);
    }
  };

  const effectiveScale = zoomMode === 'fit' ? 1 : zoomMode === 'actual' ? 1.12 : zoom;

  return (
    <div className="sim-panel">
      <div className="sim-menubar" onPointerDown={e => e.stopPropagation()}>
        <div className="sim-menu-wrap">
          <button type="button" className={'sim-menu-btn ' + (openMenu === 'edit' ? 'open' : '')} onClick={() => setOpenMenu(m => (m === 'edit' ? '' : 'edit'))}>
            Édition <ChevronDown size={11} />
          </button>
          {openMenu === 'edit' && (
            <div className="sim-dropdown">
              <button type="button" onClick={() => { setOpenMenu(''); setShowType(v => !v); }}>
                <span>Saisir / Coller du texte</span>
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); handleCopyScreenshot(); }}>
                <span>Copier la capture d’écran</span>
              </button>
            </div>
          )}
        </div>

        <div className="sim-menu-wrap">
          <button type="button" className={'sim-menu-btn ' + (openMenu === 'device' ? 'open' : '')} onClick={() => setOpenMenu(m => (m === 'device' ? '' : 'device'))}>
            Appareil <ChevronDown size={11} />
          </button>
          {openMenu === 'device' && (
            <div className="sim-dropdown">
              <button type="button" disabled={building} onClick={() => { setOpenMenu(''); handleBuildRun(); }}>
                <span>{building ? 'Compilation en cours…' : 'Compiler et lancer (Xcode)'}</span>
              </button>
              <div className="sim-dropdown-sep" />
              <button type="button" onClick={() => { setOpenMenu(''); handleHome(); }}>
                <span>Écran d’accueil</span>
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); handleHardwareButton('lock'); }}>
                <span>Verrouiller / Réveiller</span>
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); handleToggleAppearance(); }}>
                <span>{appearance === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}</span>
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); handleRotate(); }}>
                <span>Pivoter</span>
              </button>
              <div className="sim-dropdown-sep" />
              <button type="button" onClick={() => { setOpenMenu(''); loadDevices(); }}>
                <span>Actualiser la liste</span>
              </button>
            </div>
          )}
        </div>

        <div className="sim-menu-wrap">
          <button type="button" className={'sim-menu-btn ' + (openMenu === 'view' ? 'open' : '')} onClick={() => setOpenMenu(m => (m === 'view' ? '' : 'view'))}>
            Affichage <ChevronDown size={11} />
          </button>
          {openMenu === 'view' && (
            <div className="sim-dropdown">
              <button type="button" onClick={() => { setOpenMenu(''); setZoomMode('fit'); setZoom(1); }}>
                <span>Ajuster à la fenêtre</span>
                {zoomMode === 'fit' && <Check size={12} />}
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); setZoomMode('actual'); setZoom(1.12); }}>
                <span>Taille réelle</span>
                {zoomMode === 'actual' && <Check size={12} />}
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); setZoomMode('custom'); setZoom(z => Math.min(1.35, +(z + 0.1).toFixed(2))); }}>
                <span>Zoom avant</span>
              </button>
              <button type="button" onClick={() => { setOpenMenu(''); setZoomMode('custom'); setZoom(z => Math.max(0.65, +(z - 0.1).toFixed(2))); }}>
                <span>Zoom arrière</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="sim-subbar" onPointerDown={e => e.stopPropagation()}>
        <div className="sim-menu-wrap">
          <button type="button" className="sim-picker-btn" onClick={() => setOpenMenu(m => (m === 'picker' ? '' : 'picker'))}>
            <span className="sim-picker-name">{currentDevice?.name || 'Simulateur iOS'}</span>
            {currentDevice?.runtime && <span className="sim-picker-rt">{currentDevice.runtime}</span>}
            <ChevronDown size={12} />
          </button>
          {openMenu === 'picker' && (
            <div className="sim-dropdown sim-picker-menu">
              {devices.map(d => (
                <button key={d.udid} type="button" className={d.udid === selectedUdid ? 'selected' : ''} onClick={() => handleSwitchDevice(d.udid)}>
                  <span>
                    {d.name} <small>{d.runtime}</small>
                  </span>
                  {d.udid === selectedUdid && <Check size={12} />}
                </button>
              ))}
              {!devices.length && <div className="sim-dropdown-empty">Aucun simulateur détecté</div>}
            </div>
          )}
        </div>

        <div className="sim-zoom-group">
          <button
            type="button"
            title="Zoom arrière"
            onClick={() => {
              setZoomMode('custom');
              setZoom(z => Math.max(0.65, +(z - 0.1).toFixed(2)));
            }}
          >
            <ZoomOut size={14} />
          </button>
          <button
            type="button"
            className={zoomMode === 'fit' ? 'active' : ''}
            title="Ajuster à la fenêtre"
            onClick={() => {
              setZoomMode('fit');
              setZoom(1);
            }}
          >
            <Scan size={14} />
          </button>
          <button
            type="button"
            className={zoomMode === 'actual' ? 'active' : ''}
            title="Taille réelle"
            onClick={() => {
              setZoomMode('actual');
              setZoom(1.12);
            }}
          >
            <Maximize2 size={13} />
          </button>
          <button
            type="button"
            title="Zoom avant"
            onClick={() => {
              setZoomMode('custom');
              setZoom(z => Math.min(1.35, +(z + 0.1).toFixed(2)));
            }}
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      {toast && (
        <div className="sim-toast" onClick={() => setToast('')}>
          {building && <Loader2 size={12} className="spin-svg" />}
          <span>{toast}</span>
        </div>
      )}

      {frameError && <div className="sim-connection-error" role="status"><span>{frameError}</span><button type="button" onClick={()=>{setFrameError('');captureFailuresRef.current=0;setLoading(true);loadDevices();}}>Réessayer</button></div>}

      <div className="sim-stage">
        {loading && !frame ? (
          <div className="sim-empty">
            <Loader2 size={18} className="spin-svg" />
            <span>Connexion au simulateur…</span>
          </div>
        ) : !devices.length ? (
          <div className="sim-empty">
            <Smartphone size={24} />
            <span>Aucun simulateur iOS disponible dans Xcode.</span>
          </div>
        ) : (
          <div className={'sim-bezel ' + (landscape ? 'landscape' : '')} style={{ transform: `scale(${effectiveScale})` }}>
            <span className="sim-hw-btn sim-hw-action" aria-hidden="true" />
            <button type="button" className="sim-hw-btn sim-hw-vol-up" title="Volume +" onClick={() => handleHardwareButton('volume_up')} />
            <button type="button" className="sim-hw-btn sim-hw-vol-down" title="Volume −" onClick={() => handleHardwareButton('volume_down')} />
            <button type="button" className="sim-hw-btn sim-hw-power" title="Verrouiller / Réveiller" onClick={() => handleHardwareButton('lock')} />

            <div
              className={'sim-screen ' + (dragging ? 'dragging' : '')}
              ref={screenRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
            >
              {frame ? (
                <img
                  src={frame}
                  alt={currentDevice?.name || 'Simulateur iOS'}
                  draggable={false}
                  onLoad={e => {
                    const img = e.currentTarget;
                    setLandscape(img.naturalWidth > img.naturalHeight);
                  }}
                />
              ) : (
                <div className="sim-screen-blank" />
              )}
              {cursor && (
                <div className="sim-ai-cursor" style={{ left: `${(cursor.x * 100).toFixed(2)}%`, top: `${(cursor.y * 100).toFixed(2)}%` }}>
                  {cursor.tap && <span className="sim-ai-ripple" key={cursor.at} />}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <path d="M4.5 3.2L19.4 10.7L12.7 12.8L10.3 19.5L4.5 3.2Z" fill="#141518" stroke="#ffffff" strokeWidth="1.7" strokeLinejoin="round" />
                  </svg>
                  <span className="sim-ai-tag">{cursor.label}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showType && (
        <form
          className="sim-type-bar"
          onSubmit={async e => {
            e.preventDefault();
            if (!typeText.trim()) return;
            try {
              await window.aven.simType({ udid: selectedUdid || 'booted', text: typeText });
              setTypeText('');
              setTimeout(() => captureOnce(), 200);
            } catch (error: any) {
              flashToast(error.message || 'Saisie impossible', 4000);
            }
          }}
        >
          <input autoFocus value={typeText} onChange={e => setTypeText(e.target.value)} placeholder="Saisir du texte sur l’iPhone…" />
          <button type="submit">Envoyer</button>
        </form>
      )}

      <div className="sim-dock-wrap">
        <div className="sim-dock">
          <button type="button" title="Écran d’accueil" onClick={handleHome}>
            <Home size={15} />
          </button>
          <button type="button" title="Pivoter" onClick={handleRotate}>
            <RotateCw size={14} />
          </button>
          <button type="button" title="Copier la capture d’écran" onClick={handleCopyScreenshot}>
            <Camera size={15} />
          </button>
          <button type="button" className={showType ? 'on' : ''} title="Clavier iOS" onClick={() => setShowType(v => !v)}>
            <Keyboard size={15} />
          </button>
          <button type="button" disabled={building} title="Compiler et lancer le projet Xcode" onClick={handleBuildRun}>
            {building ? <Loader2 size={14} className="spin-svg" /> : <Play size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}
