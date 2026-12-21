import React from 'react';
import type { SkinLayers, SpriteLayerBox } from '../types';
import { computeSpriteCenterOffset, resolveWeaponSpriteLayers } from '../engine/stats';
import { resolveIcon, withBase } from '../lib/icons';

export function WeaponCanvas({
  layers,
  equippedModHashes,
  alt,
  expanded,
  onToggleExpand,
}: {
  layers: SkinLayers;
  equippedModHashes: string[];
  alt: string;
  expanded: boolean;
  onToggleExpand?: () => void;
}) {
  const [canvasW, canvasH] = layers.canvas;
  const layerBaseUrl = withBase(layers.url) ?? layers.url;
  const resolvedLayers = React.useMemo(
    () => resolveWeaponSpriteLayers(layers, equippedModHashes),
    [layers, equippedModHashes],
  );
  const offset = React.useMemo(
    () =>
      computeSpriteCenterOffset(
        layers.canvas,
        layers.anim ? [...resolvedLayers, layers.anim] : resolvedLayers,
      ),
    [layers, resolvedLayers],
  );

  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [videoReady, setVideoReady] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const pct = (val: number, total: number) => `${(val / total) * 100}%`;

  // Animated skin mask + video renderer (identical to Rhea's 6.DKLhbRkv.js)
  React.useEffect(() => {
    const anim = layers.anim;
    const canvas = canvasRef.current;
    if (!anim || !canvas) {
      setVideoReady(false);
      return;
    }

    let cancelled = false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loadImg = (box: SpriteLayerBox) =>
      new Promise<[HTMLImageElement, SpriteLayerBox]>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve([img, box]);
        img.onerror = reject;
        img.src = `${layerBaseUrl}/${box.file}`;
      });

    const partsOnly = resolveWeaponSpriteLayers({ ...layers, frame: null }, equippedModHashes);
    let loadedAssets: {
      frame: [HTMLImageElement, SpriteLayerBox] | null;
      parts: [HTMLImageElement, SpriteLayerBox][];
    } | null = null;

    const maskImg = new Image();
    maskImg.src = `${layerBaseUrl}/${anim.mask}`;

    const offscreen = document.createElement('canvas');
    offscreen.width = anim.w;
    offscreen.height = anim.h;
    const offCtx = offscreen.getContext('2d');

    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';

    let rafId = 0;
    const drawFrame = () => {
      if (cancelled || !loadedAssets || !offCtx || video.readyState < 2 || !maskImg.complete || !maskImg.naturalWidth) {
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const drawPart = ([img, b]: [HTMLImageElement, SpriteLayerBox]) => {
        ctx.drawImage(img, b.x, b.y, b.w, b.h);
      };
      if (loadedAssets.frame) drawPart(loadedAssets.frame);
      offCtx.globalCompositeOperation = 'copy';
      offCtx.drawImage(video, 0, 0, anim.w, anim.h);
      offCtx.globalCompositeOperation = 'destination-in';
      offCtx.drawImage(maskImg, 0, 0, anim.w, anim.h);
      ctx.drawImage(offscreen, anim.x, anim.y);
      loadedAssets.parts.forEach(drawPart);
      setVideoReady(true);
    };

    const tick = () => {
      drawFrame();
      if (!video.paused && !cancelled) {
        rafId = requestAnimationFrame(tick);
      }
    };

    video.addEventListener('playing', tick);
    video.addEventListener('seeked', tick);
    video.addEventListener('error', () => setVideoReady(false));

    Promise.all([
      layers.frame ? loadImg(layers.frame) : Promise.resolve(null),
      Promise.all(partsOnly.map(loadImg)),
    ])
      .then(([frame, parts]) => {
        if (cancelled) return;
        loadedAssets = { frame, parts };
        video.src = `${layerBaseUrl}/${anim.video}`;
        video.play().catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setVideoReady(false);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      video.pause();
      video.removeAttribute('src');
      video.load();
      setVideoReady(false);
    };
  }, [layers, layerBaseUrl, equippedModHashes]);

  const handleDownloadPng = async () => {
    setSaving(true);
    try {
      const loaded = await Promise.all(
        resolvedLayers.map(
          (box) =>
            new Promise<[HTMLImageElement, SpriteLayerBox]>((resolve, reject) => {
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => resolve([img, box]);
              img.onerror = reject;
              img.src = `${layerBaseUrl}/${box.file}`;
            }),
        ),
      );
      const outCanvas = document.createElement('canvas');
      outCanvas.width = canvasW;
      outCanvas.height = canvasH;
      const ctx = outCanvas.getContext('2d')!;
      ctx.translate(offset.x, offset.y);
      for (const [img, b] of loaded) {
        ctx.drawImage(img, b.x, b.y, b.w, b.h);
      }
      const blob = await new Promise<Blob>((resolve, reject) =>
        outCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty canvas'))), 'image/png'),
      );
      const objUrl = URL.createObjectURL(blob);
      const slug =
        alt
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'weapon';
      const link = document.createElement('a');
      link.href = objUrl;
      link.download = `${slug}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objUrl), 0);
    } catch (err) {
      console.warn(`weapon image: couldn't save ${alt}`, err);
    } finally {
      setSaving(false);
    }
  };

  const btnClass =
    'cursor-pointer p-2 bg-surface [transition:filter_150ms_ease,scale_160ms_var(--ease-out)] hover:brightness-150 motion-safe:active:scale-95 disabled:opacity-50';

  return (
    <div className="group relative w-full">
      <div
        className="relative w-full"
        role="img"
        aria-label={alt}
        style={{ aspectRatio: `${canvasW} / ${canvasH}` }}
      >
        <div
          className="absolute inset-0"
          style={{ translate: `${pct(offset.x, canvasW)} ${pct(offset.y, canvasH)}` }}
        >
          {layers.anim && (
            <canvas
              ref={canvasRef}
              width={canvasW}
              height={canvasH}
              className={`absolute inset-0 size-full ${!videoReady ? 'invisible' : ''}`}
            />
          )}
          {resolvedLayers.map((box) => (
            <img
              key={box.file}
              src={`${layerBaseUrl}/${box.file}`}
              width={box.w}
              height={box.h}
              alt=""
              decoding="async"
              className={`absolute max-w-none ${videoReady ? 'invisible' : ''}`}
              style={{
                left: pct(box.x, canvasW),
                top: pct(box.y, canvasH),
                width: pct(box.w, canvasW),
                height: pct(box.h, canvasH),
              }}
            />
          ))}
        </div>
      </div>

      <div className="absolute right-0 bottom-0 flex gap-2 opacity-0 [transition:opacity_150ms_ease] group-hover:opacity-100 focus-within:opacity-100 focus-within:transition-none [@media(hover:none)]:opacity-100">
        <button
          type="button"
          aria-label="Download Image"
          title="Download Image"
          disabled={saving}
          onClick={handleDownloadPng}
          className={btnClass}
        >
          <img width={40} height={40} alt="" src={resolveIcon('arrow_lower')} className="w-5" />
        </button>
        {onToggleExpand && (
          <button
            type="button"
            aria-label={expanded ? 'Shrink Image' : 'Enlarge Image'}
            title={expanded ? 'Shrink Image' : 'Enlarge Image'}
            onClick={onToggleExpand}
            className={`max-lg:hidden ${btnClass}`}
          >
            <img
              width={40}
              height={40}
              alt=""
              src={resolveIcon(expanded ? 'zoomout' : 'zoomin')}
              className="w-5"
            />
          </button>
        )}
      </div>
    </div>
  );
}
