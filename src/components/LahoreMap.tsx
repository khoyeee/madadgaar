import React, { useMemo } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { LAHORE_AREAS, LahoreArea, calculateHaversineKm, formatPkr } from '../constants/lahoreData';
import { TaskItem, University } from '../types';

interface LahoreMapProps {
  selectedAreaName?: string;
  workingRadiusKm?: number;
  tasks?: TaskItem[];
  highlightedTask?: TaskItem | null;
  universities?: University[];
  focusedUniversity?: University | null;
  onSelectArea?: (area: LahoreArea) => void;
  onSelectTask?: (task: TaskItem) => void;
  heightClass?: string;
}

// Bounding box covering Greater Lahore (Bahria Town SW -> Cantt/UET NE)
const MIN_LAT = 31.34;
const MAX_LAT = 31.60;
const MIN_LNG = 74.16;
const MAX_LNG = 74.48;

function project(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - MIN_LNG) / (MAX_LNG - MIN_LNG)) * 680 + 40;
  const y = (1 - (lat - MIN_LAT) / (MAX_LAT - MIN_LAT)) * 340 + 30;
  return {
    x: Math.max(24, Math.min(736, x)),
    y: Math.max(24, Math.min(376, y)),
  };
}

export const LahoreMap: React.FC<LahoreMapProps> = ({
  selectedAreaName,
  workingRadiusKm = 8,
  tasks = [],
  highlightedTask,
  universities = [],
  focusedUniversity,
  onSelectArea,
  onSelectTask,
  heightClass = 'h-72 sm:h-80',
}) => {
  const selectedArea = useMemo(
    () => LAHORE_AREAS.find((a) => a.name === selectedAreaName) || LAHORE_AREAS[0],
    [selectedAreaName]
  );

  const selectedPt = project(selectedArea.lat, selectedArea.lng);
  const radiusPx = Math.min(150, Math.max(24, workingRadiusKm * 8.5));

  const pickupPt =
    highlightedTask?.pickupLat && highlightedTask?.pickupLng
      ? project(highlightedTask.pickupLat, highlightedTask.pickupLng)
      : null;
  const dropoffPt =
    highlightedTask?.dropoffLat && highlightedTask?.dropoffLng
      ? project(highlightedTask.dropoffLat, highlightedTask.dropoffLng)
      : null;

  const uniPt = focusedUniversity ? project(focusedUniversity.lat, focusedUniversity.lng) : null;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
          <Navigation className="w-4 h-4 text-[#0B5D4B]" />
          <span>
            {focusedUniversity
              ? `${focusedUniversity.shortName} Campus Boundary`
              : `Lahore Live Area Map · ${selectedArea.name}`}
          </span>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          {focusedUniversity
            ? `Campus radius ${focusedUniversity.radiusKm} km`
            : `Helper matching radius ${workingRadiusKm} km`}
        </div>
      </div>

      <div className={`relative w-full ${heightClass} bg-[#F2F6F4]`}>
        <svg
          viewBox="0 0 760 400"
          className="w-full h-full select-none"
          role="img"
          aria-label="Interactive Lahore area and university campus map"
        >
          <defs>
            <pattern id="lahoreGrid" width="38" height="38" patternUnits="userSpaceOnUse">
              <path
                d="M 38 0 L 0 0 0 38"
                fill="none"
                stroke="#E2EAE6"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect width="760" height="400" fill="url(#lahoreGrid)" />

          {/* Lahore Canal corridor stylized river/roadway */}
          <path
            d="M 40 315 C 180 285, 290 215, 420 175 C 530 140, 620 105, 725 75"
            fill="none"
            stroke="#CFE5DF"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M 40 315 C 180 285, 290 215, 420 175 C 530 140, 620 105, 725 75"
            fill="none"
            stroke="#0B5D4B"
            strokeOpacity="0.22"
            strokeWidth="2"
            strokeDasharray="6 6"
          />

          {/* Lahore Ring Road outer loop */}
          <ellipse
            cx="405"
            cy="210"
            rx="280"
            ry="145"
            fill="none"
            stroke="#CBD5E1"
            strokeWidth="2"
            strokeDasharray="8 6"
          />

          {/* Helper working radius circle */}
          {!focusedUniversity && (
            <circle
              cx={selectedPt.x}
              cy={selectedPt.y}
              r={radiusPx}
              fill="#0B5D4B"
              fillOpacity="0.08"
              stroke="#0B5D4B"
              strokeOpacity="0.35"
              strokeWidth="1.5"
              strokeDasharray="4 4"
            />
          )}

          {/* University campus boundary circle */}
          {uniPt && focusedUniversity && (
            <circle
              cx={uniPt.x}
              cy={uniPt.y}
              r={Math.max(28, focusedUniversity.radiusKm * 14)}
              fill="#0F4C81"
              fillOpacity="0.1"
              stroke="#0F4C81"
              strokeOpacity="0.5"
              strokeWidth="2"
            />
          )}

          {/* Highlighted task route arc */}
          {pickupPt && dropoffPt && (
            <g>
              <path
                d={`M ${pickupPt.x} ${pickupPt.y} Q ${(pickupPt.x + dropoffPt.x) / 2} ${
                  Math.min(pickupPt.y, dropoffPt.y) - 36
                } ${dropoffPt.x} ${dropoffPt.y}`}
                fill="none"
                stroke="#D97706"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx={pickupPt.x} cy={pickupPt.y} r="7" fill="#0B5D4B" stroke="#fff" strokeWidth="2" />
              <circle cx={dropoffPt.x} cy={dropoffPt.y} r="7" fill="#D97706" stroke="#fff" strokeWidth="2" />
            </g>
          )}

          {/* Lahore Neighborhood Nodes */}
          {LAHORE_AREAS.map((area) => {
            const pt = project(area.lat, area.lng);
            const isSelected = area.name === selectedArea.name;
            const dist = calculateHaversineKm(selectedArea.lat, selectedArea.lng, area.lat, area.lng);
            return (
              <g
                key={area.id}
                onClick={() => onSelectArea?.(area)}
                className={onSelectArea ? 'cursor-pointer' : undefined}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 7 : 4.5}
                  fill={isSelected ? '#0B5D4B' : '#FFFFFF'}
                  stroke={isSelected ? '#FFFFFF' : '#475569'}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                <text
                  x={pt.x}
                  y={pt.y - 10}
                  textAnchor="middle"
                  className="text-[10px] font-medium fill-slate-700"
                >
                  {area.name.replace(' / Jail Road', '').replace('Allama ', '')}
                  {isSelected ? '' : dist > 0 ? ` (${dist}km)` : ''}
                </text>
              </g>
            );
          })}

          {/* University pins */}
          {universities.map((u) => {
            const pt = project(u.lat, u.lng);
            const active = focusedUniversity?.id === u.id;
            return (
              <g key={u.id}>
                <rect
                  x={pt.x - 5}
                  y={pt.y - 5}
                  width="10"
                  height="10"
                  rx="2.5"
                  fill={active ? '#0F4C81' : '#3B82F6'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                {active && (
                  <text
                    x={pt.x}
                    y={pt.y + 18}
                    textAnchor="middle"
                    className="text-[10px] font-semibold fill-[#0F4C81]"
                  >
                    {u.shortName}
                  </text>
                )}
              </g>
            );
          })}

          {/* Active Task Pins */}
          {tasks.slice(0, 14).map((task) => {
            if (!task.pickupLat || !task.pickupLng) return null;
            const pt = project(task.pickupLat, task.pickupLng);
            const isHighlighted = highlightedTask?.id === task.id;
            const pinColor =
              task.category === 'overseas'
                ? '#B45309'
                : task.category === 'university'
                ? '#0F4C81'
                : '#0B5D4B';
            return (
              <g
                key={task.id}
                onClick={() => onSelectTask?.(task)}
                className={onSelectTask ? 'cursor-pointer' : undefined}
              >
                <circle
                  cx={pt.x + 10}
                  cy={pt.y + 6}
                  r={isHighlighted ? 9 : 6.5}
                  fill={pinColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <title>
                  {task.title} · {formatPkr(task.agreedAmountPkr || task.proposedAmountPkr)}
                </title>
              </g>
            );
          })}
        </svg>

        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-600">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#0B5D4B]" /> Citywide
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#0F4C81]" /> University
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-700" /> Overseas
            </span>
          </div>
          {highlightedTask ? (
            <span className="font-mono-tabular text-slate-900 font-medium">
              {highlightedTask.pickupArea} → {highlightedTask.dropoffArea} ·{' '}
              {highlightedTask.distanceKm ?? 0} km
            </span>
          ) : (
            <span>Tap any Lahore area node to set your center</span>
          )}
        </div>
      </div>
    </div>
  );
};
