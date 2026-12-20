import React, { useEffect, useMemo, useRef } from 'react';
import { getTrackData } from '../../engine/drive3dTrack';
import {
  INFINITE_CHUNK_SAMPLES,
  getInfiniteChunk,
  getInfiniteSampleByGlobalIdx,
  isInfiniteMap,
} from '../../engine/drive3dInfiniteRoad';
import { Drive3DMapId, Drive3DState, TrafficVehicleState } from '../../types/drive3d';

interface Drive3DMiniMapProps {
  mapId: Drive3DMapId;
  drive3dState: Drive3DState;
  trafficVehicles: TrafficVehicleState[];
  trafficEnabled: boolean;
  compact?: boolean;
}

export const Drive3DMiniMap: React.FC<Drive3DMiniMapProps> = ({
  mapId,
  drive3dState,
  trafficVehicles,
  trafficEnabled,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackData = useMemo(() => getTrackData(mapId), [mapId]);
  const widthPx = compact ? 104 : 132;
  const heightPx = compact ? 50 : 62;
  const infinite = isInfiniteMap(mapId);

  // Precompute normalized polyline bounds uniformly fitted inside the wide box (fixed maps only)
  const projection = useMemo(() => {
    if (infinite) return null;
    const { samples, bounds } = trackData;
    const spanX = Math.max(40, bounds.maxX - bounds.minX);
    const spanZ = Math.max(40, bounds.maxZ - bounds.minZ);
    const padX = 8;
    const padY = 6;
    const usableW = widthPx - padX * 2;
    const usableH = heightPx - padY * 2;
    const scale = Math.min(usableW / spanX, usableH / spanZ);
    const cx = (bounds.minX + bounds.maxX) * 0.5;
    const cz = (bounds.minZ + bounds.maxZ) * 0.5;

    const toPx = (wx: number, wz: number): [number, number] => [
      widthPx * 0.5 + (wx - cx) * scale,
      heightPx * 0.5 + (wz - cz) * scale,
    ];

    const step = Math.max(1, Math.floor(samples.length / 220));
    const poly: [number, number][] = [];
    for (let i = 0; i < samples.length; i += step) {
      poly.push(toPx(samples[i].x, samples[i].z));
    }
    if (poly.length > 0) poly.push(poly[0]);

    const startS = samples[trackData.startIdx];
    const startPt = toPx(startS.x, startS.z);

    const fuelIdx =
      ((trackData.meta.fuelStation.sampleIdx % samples.length) + samples.length) % samples.length;
    const fuelS = samples[fuelIdx];
    const fuelLat = trackData.meta.fuelStation.side * trackData.meta.fuelStation.bayCenterLatM;
    const fuelPt = toPx(fuelS.x + fuelS.nx * fuelLat, fuelS.z + fuelS.nz * fuelLat);

    return { toPx, poly, startPt, fuelPt };
  }, [trackData, widthPx, heightPx, infinite]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(widthPx * dpr);
    const targetH = Math.round(heightPx * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, widthPx, heightPx);

    if (infinite && isInfiniteMap(mapId)) {
      // ── Live Heading-Up Player-Centered Scrolling Radar for Infinite Roads ──
      const rangeM = mapId === 'HIGHWAY' ? 420 : 300;
      const scale = Math.min(widthPx, heightPx) / (rangeM * 1.15);
      const px0 = drive3dState.x;
      const pz0 = drive3dState.z;
      const fx = -Math.sin(drive3dState.yaw);
      const fz = -Math.cos(drive3dState.yaw);
      const rx = -fz;
      const rz = fx;
      const centerPx = widthPx * 0.5;
      const centerPy = heightPx * 0.64;

      const worldToRadar = (wx: number, wz: number): [number, number] => {
        const dx = wx - px0;
        const dz = wz - pz0;
        const ahead = dx * fx + dz * fz;
        const right = dx * rx + dz * rz;
        return [centerPx + right * scale, centerPy - ahead * scale];
      };

      const curChunk = Math.floor(drive3dState.nearestTrackIdx / INFINITE_CHUNK_SAMPLES);
      const startIdx = (curChunk - 1) * INFINITE_CHUNK_SAMPLES;
      const endIdx = (curChunk + 5) * INFINITE_CHUNK_SAMPLES;

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let gi = startIdx; gi <= endIdx; gi += 2) {
        const s = getInfiniteSampleByGlobalIdx(mapId, gi);
        const [sx, sy] = worldToRadar(s.x, s.z);
        if (gi === startIdx) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.lineWidth = mapId === 'HIGHWAY' ? 5.2 : 3.8;
      ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Upcoming Fuel Station badges ('F')
      for (let c = curChunk - 1; c <= curChunk + 5; c++) {
        const ch = getInfiniteChunk(mapId, c);
        if (!ch.fuelStation) continue;
        const fs = ch.fuelStation;
        const fuelS = getInfiniteSampleByGlobalIdx(mapId, fs.sampleIdx);
        const [fxp, fyp] = worldToRadar(
          fuelS.x + fuelS.nx * fs.side * fs.bayCenterLatM,
          fuelS.z + fuelS.nz * fs.side * fs.bayCenterLatM
        );
        if (fxp < -6 || fxp > widthPx + 6 || fyp < -6 || fyp > heightPx + 6) continue;
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(fxp, fyp, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#052e16';
        ctx.font = 'bold 5.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('F', fxp, fyp + 0.3);
      }

      // Live NPC traffic dots around player
      if (trafficEnabled && trafficVehicles.length > 0) {
        for (let i = 0; i < trafficVehicles.length; i++) {
          const tv = trafficVehicles[i];
          const [tx, ty] = worldToRadar(tv.x, tv.z);
          if (tx < -4 || tx > widthPx + 4 || ty < -4 || ty > heightPx + 4) continue;
          ctx.fillStyle = tv.direction === 1 ? '#22d3ee' : '#fb7185';
          if (tv.vehicleClass === 'HTV') {
            ctx.fillRect(tx - 1.7, ty - 1.7, 3.4, 3.4);
          } else {
            ctx.beginPath();
            ctx.arc(tx, ty, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Centered upward-pointing player arrow
      ctx.save();
      ctx.translate(centerPx, centerPy);
      ctx.beginPath();
      ctx.moveTo(0, -5.0);
      ctx.lineTo(-3.2, 3.2);
      ctx.lineTo(0, 1.6);
      ctx.lineTo(3.2, 3.2);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (!projection) return;
    const { poly, startPt, fuelPt, toPx } = projection;
    if (poly.length > 1) {
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.lineWidth = 3.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Start/finish dot
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(startPt[0], startPt[1], 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Fuel station badge ('F')
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(fuelPt[0], fuelPt[1], 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#052e16';
    ctx.font = 'bold 5.5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('F', fuelPt[0], fuelPt[1] + 0.3);

    // Live NPC traffic dots
    if (trafficEnabled && trafficVehicles.length > 0) {
      for (let i = 0; i < trafficVehicles.length; i++) {
        const tv = trafficVehicles[i];
        const [tx, tz] = toPx(tv.x, tv.z);
        const isHtv = tv.vehicleClass === 'HTV';
        const isForward = tv.direction === 1;
        ctx.fillStyle = isForward ? '#22d3ee' : '#fb7185';
        if (isHtv) {
          ctx.fillRect(tx - 1.8, tz - 1.8, 3.6, 3.6);
        } else {
          ctx.beginPath();
          ctx.arc(tx, tz, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Directional Player Arrow (world forward is (-sin(yaw), -cos(yaw)))
    const [px, pz] = toPx(drive3dState.x, drive3dState.z);
    const fx = -Math.sin(drive3dState.yaw);
    const fz = -Math.cos(drive3dState.yaw);
    const angle = Math.atan2(fz, fx);

    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(5.0, 0);
    ctx.lineTo(-3.4, -3.1);
    ctx.lineTo(-1.8, 0);
    ctx.lineTo(-3.4, 3.1);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }, [
    projection,
    infinite,
    mapId,
    drive3dState.x,
    drive3dState.z,
    drive3dState.yaw,
    drive3dState.nearestTrackIdx,
    trafficEnabled,
    trafficVehicles,
    widthPx,
    heightPx,
  ]);

  const ltv = trackData.meta.speedLimitLtvKmh;
  const htv = trackData.meta.speedLimitHtvKmh;
  const slopePct = drive3dState.roadSlopePercent ?? 0;

  return (
    <div
      className="pointer-events-none select-none rounded-lg bg-[#090d14] border border-white/15 px-1.5 py-1 shadow-xl flex flex-col items-center gap-0.5"
      style={{ width: widthPx + 12 }}
    >
      <div className="relative" style={{ width: widthPx, height: heightPx }}>
        <canvas ref={canvasRef} style={{ width: widthPx, height: heightPx }} />
        <span className="absolute top-0 left-0 text-[6.5px] font-mono-tabular font-bold text-slate-400 tracking-wider leading-none">
          {infinite ? 'LHT ∞' : 'LHT'}
        </span>
        {Math.abs(slopePct) >= 2 && (
          <span
            className={`absolute top-0 right-0 text-[7px] font-mono-tabular font-bold leading-none ${
              slopePct < 0 ? 'text-amber-300' : 'text-sky-300'
            }`}
          >
            {slopePct > 0 ? `+${slopePct}%` : `${slopePct}%`}
          </span>
        )}
      </div>
      <div className="w-full text-center font-mono-tabular leading-none text-[7px] border-t border-white/10 pt-0.5 text-slate-300 whitespace-nowrap">
        {ltv > 0 ? (
          <span>
            <span className="text-sky-300 font-bold">{ltv}</span>
            <span className="text-slate-500">/</span>
            <span className="text-amber-300 font-bold">{htv}</span>
            <span className="text-slate-500"> km/h</span>
          </span>
        ) : (
          <span className="text-emerald-300 font-bold">NO LIMIT</span>
        )}
      </div>
    </div>
  );
};
