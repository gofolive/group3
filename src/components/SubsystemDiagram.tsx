import type { SubsystemId } from '../types/knowledge.ts';
import { SUBSYSTEM_META } from '../engine/seedData.ts';

interface SubsystemDiagramProps {
  selectedSubsystem: SubsystemId | 'all';
  onSelectSubsystem: (subsystem: SubsystemId | 'all') => void;
  symptomCountsBySubsystem: Record<SubsystemId, number>;
}

const NODE_POSITIONS: {
  id: SubsystemId;
  x: number;
  y: number;
  w: number;
  h: number;
  layer: 'Hardware' | 'Software';
}[] = [
  { id: 'power', x: 16, y: 20, w: 156, h: 52, layer: 'Hardware' },
  { id: 'memory_cpu', x: 188, y: 20, w: 156, h: 52, layer: 'Hardware' },
  { id: 'thermal', x: 360, y: 20, w: 156, h: 52, layer: 'Hardware' },
  { id: 'display', x: 532, y: 20, w: 156, h: 52, layer: 'Hardware' },
  { id: 'storage', x: 102, y: 98, w: 172, h: 52, layer: 'Hardware' },
  { id: 'os_software', x: 294, y: 98, w: 172, h: 52, layer: 'Software' },
  { id: 'network', x: 486, y: 98, w: 172, h: 52, layer: 'Software' },
];

export function SubsystemDiagram({
  selectedSubsystem,
  onSelectSubsystem,
  symptomCountsBySubsystem,
}: SubsystemDiagramProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            System Fault Topology
          </h3>
          <p className="text-xs text-slate-500">
            Select a hardware or software subsystem node to filter observed symptoms
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelectSubsystem('all')}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedSubsystem === 'all'
              ? 'bg-blue-700 text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          All Subsystems
        </button>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 704 170"
          className="h-auto w-full min-w-[580px]"
          role="img"
          aria-label="Computer troubleshooting subsystem topology map"
        >
          {/* Connection Bus Lines */}
          <line x1="94" y1="72" x2="94" y2="85" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="266" y1="72" x2="266" y2="85" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="438" y1="72" x2="438" y2="85" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="610" y1="72" x2="610" y2="85" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="94" y1="85" x2="610" y2="85" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="188" y1="85" x2="188" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="380" y1="85" x2="380" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />
          <line x1="572" y1="85" x2="572" y2="98" stroke="#CBD5E1" strokeWidth="1.5" />

          {NODE_POSITIONS.map((node) => {
            const meta = SUBSYSTEM_META[node.id];
            const isSelected = selectedSubsystem === node.id;
            const activeSymptoms = symptomCountsBySubsystem[node.id] || 0;

            return (
              <g
                key={node.id}
                onClick={() => onSelectSubsystem(isSelected ? 'all' : node.id)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSubsystem(isSelected ? 'all' : node.id);
                  }
                }}
              >
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.w}
                  height={node.h}
                  rx={6}
                  fill={isSelected ? '#EFF6FF' : activeSymptoms > 0 ? '#F8FAFC' : '#FFFFFF'}
                  stroke={isSelected ? '#1D4ED8' : activeSymptoms > 0 ? '#2563EB' : '#CBD5E1'}
                  strokeWidth={isSelected ? 1.75 : 1}
                />
                <text
                  x={node.x + 12}
                  y={node.y + 21}
                  fill={isSelected ? '#1E3A8A' : '#0F172A'}
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {meta.shortLabel}
                </text>
                <text
                  x={node.x + 12}
                  y={node.y + 39}
                  fill={activeSymptoms > 0 ? '#1D4ED8' : '#64748B'}
                  fontSize="10.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {activeSymptoms > 0
                    ? `${activeSymptoms} active fault${activeSymptoms > 1 ? 's' : ''}`
                    : meta.domainType}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
