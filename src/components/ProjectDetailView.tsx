import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Info, Mail, X } from 'lucide-react';
import { motion } from 'motion/react';
import { PROJECTS, ProjectCaseStudy } from '@/src/data/projects';
import { ProjectDemoRenderer } from '@/src/components/ProjectDemoRenderer';

interface ProjectDetailViewProps {
  project: ProjectCaseStudy;
  onClose: () => void;
  onSelectProject: (id: ProjectCaseStudy['id']) => void;
}

export function ProjectDetailView({
  project,
  onClose,
  onSelectProject,
}: ProjectDetailViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const isImmersive3DApp =
    project.id === 'skyfarm' || project.id === 'mungo';

  useEffect(() => {
    setImgFailed(false);
    setInfoOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [project.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (infoOpen) setInfoOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, infoOpen]);

  const currentIdx = PROJECTS.findIndex((p) => p.id === project.id);
  const prevProject = PROJECTS[(currentIdx - 1 + PROJECTS.length) % PROJECTS.length];
  const nextProject = PROJECTS[(currentIdx + 1) % PROJECTS.length];

  if (isImmersive3DApp) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.24 }}
        className="fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-[#050505] text-[#F5F5F3]"
      >
        {/* Full-Screen Interactive 3D Environment */}
        <div className="w-full h-full">
          <ProjectDemoRenderer projectId={project.id} fullScreen />
        </div>

        {/* Minimal Floating Top-Left Navigation & Compact Info Trigger */}
        <div className="pointer-events-none fixed top-3 left-3 sm:top-4 sm:left-4 z-50 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.12em] bg-[#08080A]/92 border border-white/20 text-zinc-200 hover:text-white hover:border-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Portfolio</span>
          </button>

          <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 text-[11px] font-mono bg-[#08080A]/92 border border-white/15 text-zinc-300 whitespace-nowrap shrink-0">
            <span className="text-white font-medium">
              {project.index} · {project.title}
            </span>
            <span aria-hidden="true" className="text-zinc-600">
              /
            </span>
            <button
              type="button"
              onClick={() => setInfoOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-zinc-300 hover:text-white transition-colors cursor-pointer"
            >
              <Info className="w-3 h-3" />
              <span>{infoOpen ? 'Hide Info' : 'Project Info'}</span>
            </button>
          </div>

          <div className="pointer-events-auto inline-flex items-center bg-[#08080A]/92 border border-white/15">
            <button
              type="button"
              onClick={() => onSelectProject(prevProject.id)}
              className="px-2.5 py-1.5 text-[11px] font-mono text-zinc-400 hover:text-white transition-colors border-r border-white/15 cursor-pointer whitespace-nowrap shrink-0"
              title={`Previous: ${prevProject.title}`}
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => onSelectProject(nextProject.id)}
              className="px-2.5 py-1.5 text-[11px] font-mono text-zinc-400 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={`Next: ${nextProject.title}`}
            >
              Next
            </button>
          </div>
        </div>

        {/* Compact Floating Project Info Popover (Replaces Editorial Magazine Page) */}
        {infoOpen && (
          <div className="fixed top-14 left-3 sm:top-16 sm:left-4 z-50 w-[min(380px,calc(100vw-24px))] bg-[#08080A]/95 border border-white/20 p-4 space-y-3 text-xs shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500">
                  {project.index} · {project.domain}
                </div>
                <div className="text-base font-medium text-white mt-0.5">
                  {project.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Close project info"
                className="p-1 text-zinc-400 hover:text-white border border-white/15 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-zinc-300 leading-relaxed">{project.summary}</p>
            <p className="text-zinc-400 leading-relaxed text-[11px]">
              {project.architectureNote}
            </p>

            <div className="pt-2 border-t border-white/12 space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-500">
                Technologies
              </div>
              <div className="font-mono text-[11px] text-zinc-200">
                {project.technologies.join(' · ')}
              </div>
            </div>

            <div className="pt-2 border-t border-white/12 text-[10px] font-mono text-zinc-400">
              {project.simulationNotice}
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.28 }}
      className="min-h-screen bg-[#050505] text-[#F5F5F3]"
    >
      {/* Dedicated Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/12 bg-[#050505]/95">
        <div className="max-w-[1400px] mx-auto px-6 lg:px-12 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Selected Work</span>
          </button>

          <div className="hidden md:flex items-center gap-3 text-xs font-mono text-zinc-400 whitespace-nowrap shrink-0">
            <span className="text-white">{project.index}.</span>
            <span>{project.title}</span>
            <span aria-hidden="true">·</span>
            <span>{project.year}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectProject(prevProject.id)}
              className="px-3 py-1.5 text-xs font-mono border border-white/15 text-zinc-300 hover:text-white hover:border-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => onSelectProject(nextProject.id)}
              className="px-3 py-1.5 text-xs font-mono border border-white/15 text-zinc-300 hover:text-white hover:border-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-6 lg:px-12 py-12 lg:py-20 space-y-16">
        {/* Editorial Title Spread */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-end border-b border-white/12 pb-12">
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
              <span>Case Study {project.index}</span>
              <span aria-hidden="true">·</span>
              <span>{project.domain}</span>
            </div>
            <h1 className="font-editorial text-5xl sm:text-6xl lg:text-7xl tracking-tight text-white leading-[1.02] text-balance">
              {project.title}
            </h1>
            <p className="text-lg sm:text-xl text-zinc-300 max-w-2xl leading-relaxed">
              {project.subtitle}
            </p>
          </div>

          <div className="lg:col-span-4 space-y-4 text-xs text-zinc-400">
            <div>
              <span className="block font-mono uppercase tracking-wider text-zinc-500 mb-1">
                Core Technologies
              </span>
              <div className="text-zinc-200 leading-relaxed">
                {project.technologies.join(' · ')}
              </div>
            </div>
            <div>
              <span className="block font-mono uppercase tracking-wider text-zinc-500 mb-1">
                Demonstration Scope
              </span>
              <div className="text-zinc-300">{project.simulationNotice}</div>
            </div>
          </div>
        </section>

        {/* Editorial Plate (Shown only for legacy image-backed plates) */}
        {!project.preferLiveDemoAsPrimary && project.image && (
          <section className="relative overflow-hidden border border-white/12 bg-[#0B0B0D] aspect-[16/9] max-h-[580px] w-full">
            {!imgFailed ? (
              <img
                src={project.image}
                alt={project.imageAlt}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover grayscale contrast-110"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-[#0C0C0E] p-8 text-center">
                <span className="font-editorial text-4xl text-white">{project.title}</span>
                <span className="text-xs font-mono text-zinc-500 mt-2">{project.domain}</span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505]/70 via-transparent to-transparent" />
            <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-zinc-300">
              <span>Plate {project.index} — {project.title} Visual Study</span>
              <span>Workflow: {project.workflowSteps.join(' → ')}</span>
            </div>
          </section>
        )}

        {/* Live Interactive 3D Demonstration (Leads directly when preferLiveDemoAsPrimary is true) */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-500">
                Interactive 3D Demonstration
              </span>
              <h2 className="font-editorial text-3xl sm:text-4xl text-white mt-1">
                {project.title} Working Environment
              </h2>
            </div>
            <a
              href={`mailto:sudeepbhulla7@gmail.com?subject=${encodeURIComponent(
                `Inquiry regarding ${project.title}`
              )}`}
              className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-300 hover:text-white border-b border-white/30 pb-1 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Request Technical Walkthrough</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <ProjectDemoRenderer projectId={project.id} />
        </section>

        {/* Architectural Narrative */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 border-t border-white/12 pt-12">
          <div className="lg:col-span-4 space-y-3">
            <h2 className="font-editorial text-3xl text-white">
              System Architecture &amp; Context
            </h2>
            <div className="text-xs font-mono text-zinc-400">
              Workflow: {project.workflowSteps.join(' → ')}
            </div>
          </div>
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-8 text-sm text-zinc-300 leading-relaxed">
            <p>{project.summary}</p>
            <p>{project.architectureNote}</p>
          </div>
        </section>

        {/* Next Case Study Footer Navigation */}
        <section className="border-t border-white/15 pt-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-500">
              Next Case Study
            </span>
            <h3 className="font-editorial text-3xl sm:text-4xl text-white mt-1">
              {nextProject.index}. {nextProject.title}
            </h3>
            <p className="text-xs text-zinc-400 mt-1">{nextProject.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onSelectProject(nextProject.id)}
            className="inline-flex items-center gap-2.5 px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Explore {nextProject.title}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </main>
    </motion.div>
  );
}
