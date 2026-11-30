import { useState } from 'react';
import { ArrowUpRight, Layers, Play } from 'lucide-react';
import { ProjectCaseStudy } from '@/src/data/projects';
import { ProjectDemoRenderer } from '@/src/components/ProjectDemoRenderer';

interface CinematicCaseStudyProps {
  project: ProjectCaseStudy;
  reversed?: boolean;
  onExplore: (id: ProjectCaseStudy['id']) => void;
}

export function CinematicCaseStudy({
  project,
  reversed = false,
  onExplore,
}: CinematicCaseStudyProps) {
  const is3DPrimary = Boolean(project.preferLiveDemoAsPrimary);
  const [mode, setMode] = useState<'editorial' | 'demo'>(
    is3DPrimary ? 'demo' : 'editorial'
  );
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <article
      id={`project-${project.id}`}
      className="case-study-block border-t border-white/15 py-16 lg:py-24"
    >
      {/* Case Study Editorial Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end mb-10">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tracking-[0.14em] uppercase text-zinc-400">
            <span className="text-white">{project.index}</span>
            <span aria-hidden="true">·</span>
            <span>{project.domain}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{project.year}</span>
          </div>
          <h3 className="font-editorial text-4xl sm:text-5xl lg:text-6xl tracking-tight text-white leading-[1.04] text-balance">
            {project.title}
          </h3>
          <p className="text-base sm:text-lg text-zinc-300 max-w-2xl leading-relaxed">
            {project.subtitle}
          </p>
        </div>

        <div className="lg:col-span-5 flex flex-col lg:items-end justify-end gap-5">
          <p className="text-sm text-zinc-400 leading-relaxed lg:text-right max-w-md">
            {project.summary}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {!is3DPrimary && (
              <div className="inline-flex border border-white/20 bg-[#0A0A0B] p-0.5">
                <button
                  type="button"
                  onClick={() => setMode('editorial')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'editorial'
                      ? 'bg-white text-black font-medium'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Editorial Plate</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('demo')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'demo'
                      ? 'bg-white text-black font-medium'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{project.has3D ? 'Live 3D Demo' : 'Interactive Demo'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => onExplore(project.id)}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium uppercase tracking-[0.14em] bg-white text-black hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Explore Project</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Visual Frame or Live Interactive 3D Demonstration */}
      {mode === 'editorial' && !is3DPrimary ? (
        <div
          className={`grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch ${
            reversed ? 'lg:flex-row-reverse' : ''
          }`}
        >
          <div
            className={`lg:col-span-9 relative overflow-hidden border border-white/12 bg-[#0B0B0D] aspect-[16/9] group cursor-pointer ${
              reversed ? 'lg:order-2' : 'lg:order-1'
            }`}
            onClick={() => onExplore(project.id)}
          >
            {!imgFailed ? (
              <img
                src={project.image}
                alt={project.imageAlt}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover grayscale contrast-110 transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#0C0C0E] p-8 text-center">
                <span className="font-editorial text-4xl text-white">
                  {project.title}
                </span>
                <span className="text-xs font-mono text-zinc-500 mt-2">
                  {project.domain}
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505]/80 via-transparent to-transparent" />
            <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs font-mono text-zinc-300">
              <span>{project.simulationNotice}</span>
              <span className="hidden sm:inline underline underline-offset-4">
                Open Case Study
              </span>
            </div>
          </div>

          <div
            className={`lg:col-span-3 flex flex-col justify-between border border-white/12 bg-[#09090A] p-6 ${
              reversed ? 'lg:order-1' : 'lg:order-2'
            }`}
          >
            <div className="space-y-6">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 mb-2">
                  Architecture
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {project.architectureNote}
                </p>
              </div>

              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 mb-2">
                  Pipeline Flow
                </div>
                <ol className="space-y-1.5 text-xs font-mono text-zinc-300">
                  {project.workflowSteps.map((step, idx) => (
                    <li key={step} className="flex items-center gap-2">
                      <span className="text-zinc-500 tabular-nums">0{idx + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>

            <div className="pt-6 border-t border-white/12 mt-6 space-y-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-zinc-500 mb-1.5">
                  Technologies
                </div>
                <div className="text-xs text-zinc-300 leading-relaxed">
                  {project.technologies.join(' · ')}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMode('demo')}
                className="w-full py-2.5 px-4 text-xs font-mono uppercase tracking-[0.12em] border border-white/25 text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
              >
                Launch Interactive Preview
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <ProjectDemoRenderer projectId={project.id} compact />
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs text-zinc-500">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="text-zinc-300">{project.technologies.join(' · ')}</span>
              <span aria-hidden="true">·</span>
              <span>{project.simulationNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => onExplore(project.id)}
              className="text-zinc-300 hover:text-white underline underline-offset-4 font-mono uppercase tracking-wider cursor-pointer"
            >
              Open Full-Screen Case Study
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
