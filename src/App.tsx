import { FormEvent, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, Check, Copy, Mail, MapPin, Menu, X } from 'lucide-react';
import { PROJECTS, ProjectId } from '@/src/data/projects';
import { HeroSculpture3D } from '@/src/components/three/HeroSculpture3D';
import { CinematicCaseStudy } from '@/src/components/CinematicCaseStudy';
import { ProjectDetailView } from '@/src/components/ProjectDetailView';
import { MungoDemo } from '@/src/components/demos/MungoDemo';
import { SkyFarmDemo } from '@/src/components/demos/SkyFarmDemo';

gsap.registerPlugin(ScrollTrigger);

export default function App() {
  const [activeProjectId, setActiveProjectId] = useState<ProjectId | null>(null);
  const [featuredLab, setFeaturedLab] = useState<'mungo' | 'skyfarm'>('mungo');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState('');

  const mainRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeProjectId !== null) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.utils.toArray<HTMLElement>('.case-study-block').forEach((el) => {
        gsap.from(el, {
          y: 26,
          opacity: 0,
          duration: 0.7,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, mainRef);

    return () => ctx.revert();
  }, [activeProjectId]);

  const activeProject = activeProjectId
    ? PROJECTS.find((p) => p.id === activeProjectId) || null
    : null;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText('sudeepbhulla7@gmail.com');
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim() || !contactMessage.trim()) {
      setContactStatus('Please complete all fields before opening your mail draft.');
      return;
    }
    const subject = encodeURIComponent(`Portfolio Inquiry from ${contactName.trim()}`);
    const body = encodeURIComponent(
      `Name: ${contactName.trim()}\nEmail: ${contactEmail.trim()}\n\n${contactMessage.trim()}`
    );
    window.location.href = `mailto:sudeepbhulla7@gmail.com?subject=${subject}&body=${body}`;
    setContactStatus('Prepared email draft in your default mail client.');
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F3] relative">
      <div className="film-grain pointer-events-none fixed inset-0 z-50 opacity-50" />

      <AnimatePresence mode="wait">
        {activeProject ? (
          <ProjectDetailView
            key={activeProject.id}
            project={activeProject}
            onClose={() => setActiveProjectId(null)}
            onSelectProject={(id) => setActiveProjectId(id)}
          />
        ) : (
          <div ref={mainRef} key="home">
            {/* Top Bar Contract: 3 Zones, 1 Row */}
            <header className="sticky top-0 z-40 border-b border-white/12 bg-[#050505]/95">
              <div className="max-w-[1400px] mx-auto px-6 lg:px-12 h-16 flex items-center justify-between gap-8">
                {/* Zone 1: Single text element wordmark */}
                <a
                  href="#top"
                  className="font-editorial text-xl sm:text-2xl tracking-tight text-white whitespace-nowrap shrink-0"
                >
                  Sudeep Bhulla
                </a>

                {/* Zone 2: 4 single-line nav links */}
                <nav
                  aria-label="Primary Navigation"
                  className="hidden md:flex items-center gap-8 text-xs font-medium tracking-[0.08em] uppercase text-zinc-400"
                >
                  <a
                    href="#work"
                    className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                  >
                    Work
                  </a>
                  <a
                    href="#demonstrations"
                    className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                  >
                    Demonstrations
                  </a>
                  <a
                    href="#practice"
                    className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                  >
                    Practice
                  </a>
                  <a
                    href="#contact"
                    className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                  >
                    Contact
                  </a>
                </nav>

                {/* Zone 3: 1 primary action */}
                <div className="flex items-center gap-3 shrink-0">
                  <a
                    href="#contact"
                    className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-white text-black hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Get in Touch</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    aria-label="Toggle Menu"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    className="md:hidden p-2 text-zinc-200 border border-white/15 cursor-pointer"
                  >
                    {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mobileMenuOpen && (
                <div className="md:hidden border-t border-white/12 bg-[#08080A] px-6 py-4 flex flex-col gap-3 text-xs uppercase tracking-widest text-zinc-300">
                  <a href="#work" onClick={() => setMobileMenuOpen(false)}>Work</a>
                  <a href="#demonstrations" onClick={() => setMobileMenuOpen(false)}>Demonstrations</a>
                  <a href="#practice" onClick={() => setMobileMenuOpen(false)}>Practice</a>
                  <a href="#contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
                </div>
              )}
            </header>

            <main id="top">
              {/* HERO SECTION */}
              <section className="max-w-[1400px] mx-auto px-6 lg:px-12 pt-12 pb-16 lg:pt-20 lg:pb-24">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                  {/* Left Column: Editorial Typographic Hierarchy */}
                  <div className="lg:col-span-7 flex flex-col justify-between gap-10 py-2">
                    <div className="space-y-6">
                      <div className="hero-stagger flex flex-wrap items-center gap-2.5 text-xs font-mono tracking-[0.16em] uppercase text-zinc-400">
                        <span className="text-white">HI, I&apos;M SUDEEP BHULLA</span>
                        <span aria-hidden="true">·</span>
                        <span>AI &amp; MACHINE LEARNING ENGINEER</span>
                      </div>

                      <h1 className="hero-stagger font-editorial text-5xl sm:text-7xl xl:text-[5.25rem] tracking-[-0.02em] leading-[0.96] text-white text-balance">
                        Building Intelligence.
                        <br />
                        Creating Impact.
                      </h1>

                      <p className="hero-stagger text-base sm:text-lg text-zinc-300 max-w-xl leading-relaxed">
                        I build intelligent applications and explore Artificial Intelligence,
                        Machine Learning, Generative AI and Agentic Systems.
                      </p>
                    </div>

                    <div className="hero-stagger space-y-7">
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-zinc-400 border-t border-white/12 pt-5">
                        <span className="inline-flex items-center gap-1.5 text-zinc-200">
                          <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                          <span>Bengaluru, India</span>
                        </span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span>Open to internships and job opportunities</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-5">
                        <a
                          href="#work"
                          className="inline-flex items-center gap-2.5 px-6 py-3.5 text-xs font-medium uppercase tracking-[0.15em] bg-white text-black hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>Explore My Work</span>
                          <ArrowDownRight className="w-4 h-4" />
                        </a>
                        <a
                          href="#demonstrations"
                          className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-300 hover:text-white border-b border-white/30 pb-1 transition-colors whitespace-nowrap shrink-0"
                        >
                          Interactive 3D Lab
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Monochrome 3D Kinetic Intelligence Sculpture */}
                  <div className="lg:col-span-5 border border-white/15 bg-[#050505] overflow-hidden flex items-stretch">
                    <HeroSculpture3D />
                  </div>
                </div>

                {/* Editorial Index Strip below hero split */}
                <div className="mt-14 pt-6 border-t border-white/12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6">
                  {PROJECTS.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setActiveProjectId(proj.id)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="text-[11px] font-mono tabular-nums text-zinc-500 group-hover:text-white transition-colors">
                        {proj.index}
                      </div>
                      <div className="font-editorial text-xl text-zinc-200 group-hover:text-white transition-colors mt-0.5 truncate">
                        {proj.title}
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* FEATURED INTERACTIVE 3D LABORATORY */}
              <section
                id="demonstrations"
                className="border-t border-white/15 bg-[#070708] py-16 lg:py-24"
              >
                <div className="max-w-[1400px] mx-auto px-6 lg:px-12 space-y-8">
                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                    <div>
                      <div className="text-xs font-mono uppercase tracking-[0.15em] text-zinc-500">
                        Interactive 3D Demonstrations
                      </div>
                      <h2 className="font-editorial text-4xl sm:text-5xl text-white mt-2 text-balance">
                        Systems Experienced in Motion
                      </h2>
                    </div>

                    <div className="inline-flex border border-white/20 bg-[#050505] p-0.5 self-start">
                      <button
                        type="button"
                        onClick={() => setFeaturedLab('mungo')}
                        className={`px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          featuredLab === 'mungo'
                            ? 'bg-white text-black font-medium'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Mungo · 3D Warehouse
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeaturedLab('skyfarm')}
                        className={`px-4 py-2 text-xs font-mono uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          featuredLab === 'skyfarm'
                            ? 'bg-white text-black font-medium'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        SkyFarm · Drone Vision 3D
                      </button>
                    </div>
                  </div>

                  {featuredLab === 'mungo' ? <MungoDemo /> : <SkyFarmDemo />}
                </div>
              </section>

              {/* SELECTED WORKS — ALL 6 CINEMATIC CASE STUDIES */}
              <section id="work" className="max-w-[1400px] mx-auto px-6 lg:px-12 pt-20 pb-8">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-[0.15em] text-zinc-500">
                      Selected Case Studies · 01 — 06
                    </div>
                    <h2 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-white mt-2">
                      Engineering &amp; Research Archive
                    </h2>
                  </div>
                  <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
                    Every work below includes an interactive simulation or prototype alongside
                    its architectural workflow. Select any project to open its full case study.
                  </p>
                </div>

                <div>
                  {PROJECTS.map((project, idx) => (
                    <CinematicCaseStudy
                      key={project.id}
                      project={project}
                      reversed={idx % 2 === 1}
                      onExplore={(id) => setActiveProjectId(id)}
                    />
                  ))}
                </div>
              </section>

              {/* PRACTICE & CAPABILITIES */}
              <section
                id="practice"
                className="border-t border-white/15 bg-[#070708] py-20 lg:py-28"
              >
                <div className="max-w-[1400px] mx-auto px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="text-xs font-mono uppercase tracking-[0.15em] text-zinc-500">
                      Engineering Practice
                    </div>
                    <h2 className="font-editorial text-4xl sm:text-5xl text-white leading-[1.06] text-balance">
                      From Mathematical Rigor to Interactive Systems
                    </h2>
                    <p className="text-sm text-zinc-400 leading-relaxed pt-2">
                      Based in Bengaluru, India, I focus on bridging foundational machine
                      learning, generative AI orchestration, and crisp frontend interfaces so
                      complex intelligence remains observable and human-legible.
                    </p>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-8 border-t lg:border-t-0 border-white/12 pt-8 lg:pt-0">
                    <div className="space-y-3 border-t border-white/20 pt-4">
                      <div className="text-xs font-mono uppercase tracking-[0.12em] text-zinc-400">
                        01. AI &amp; Machine Learning
                      </div>
                      <h3 className="font-editorial text-2xl text-white">
                        Predictive &amp; Vision Models
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        PyTorch · Scikit-learn · OpenCV · Computer Vision · Anomaly Scoring ·
                        Exploratory Statistical Analysis
                      </p>
                    </div>

                    <div className="space-y-3 border-t border-white/20 pt-4">
                      <div className="text-xs font-mono uppercase tracking-[0.12em] text-zinc-400">
                        02. Generative &amp; Agentic AI
                      </div>
                      <h3 className="font-editorial text-2xl text-white">
                        Multi-Agent Coordination
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Task Decomposition · Structured Tool Routing · Verification Handoffs ·
                        Context Synthesis
                      </p>
                    </div>

                    <div className="space-y-3 border-t border-white/20 pt-4">
                      <div className="text-xs font-mono uppercase tracking-[0.12em] text-zinc-400">
                        03. Full-Stack &amp; Data
                      </div>
                      <h3 className="font-editorial text-2xl text-white">
                        Production Interfaces
                      </h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        Python · TypeScript · React · Three.js · SQL · Edge Telemetry on
                        Raspberry Pi
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* CONTACT & AVAILABILITY */}
              <section
                id="contact"
                className="border-t border-white/15 py-20 lg:py-28 max-w-[1400px] mx-auto px-6 lg:px-12"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                  <div className="lg:col-span-6 space-y-6">
                    <div className="text-xs font-mono uppercase tracking-[0.15em] text-zinc-500">
                      Availability &amp; Contact
                    </div>
                    <h2 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-white leading-[1.04] text-balance">
                      Open to internships and job opportunities.
                    </h2>
                    <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
                      Interested in AI &amp; Machine Learning engineering roles, applied
                      research internships, and agentic systems collaborations.
                    </p>

                    <div className="space-y-3 pt-4 border-t border-white/12 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="font-mono uppercase tracking-wider text-zinc-500">
                          Direct Email
                        </span>
                        <div className="flex items-center gap-3">
                          <a
                            href="mailto:sudeepbhulla7@gmail.com"
                            className="font-mono text-white hover:underline underline-offset-4"
                          >
                            sudeepbhulla7@gmail.com
                          </a>
                          <button
                            type="button"
                            onClick={handleCopyEmail}
                            aria-label="Copy email address"
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-white/20 text-zinc-300 hover:text-white hover:border-white transition-colors cursor-pointer"
                          >
                            {copiedEmail ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono uppercase tracking-wider text-zinc-500">
                          Location
                        </span>
                        <span className="text-zinc-200">Bengaluru, India</span>
                      </div>
                    </div>
                  </div>

                  <form
                    onSubmit={handleContactSubmit}
                    className="lg:col-span-6 border border-white/15 bg-[#09090A] p-6 sm:p-8 space-y-4"
                  >
                    <div className="text-xs font-mono uppercase tracking-[0.14em] text-zinc-400">
                      Send a Note
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
                          Name
                        </label>
                        <input
                          type="text"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Your name"
                          className="w-full px-3.5 py-2.5 text-xs bg-[#050505] border border-white/20 text-white placeholder:text-zinc-600 focus:outline-none focus:border-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
                          Email
                        </label>
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@company.com"
                          className="w-full px-3.5 py-2.5 text-xs bg-[#050505] border border-white/20 text-white placeholder:text-zinc-600 focus:outline-none focus:border-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
                        Message
                      </label>
                      <textarea
                        rows={4}
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="Share details about the role, team, or project..."
                        className="w-full p-3.5 text-xs bg-[#050505] border border-white/20 text-white placeholder:text-zinc-600 focus:outline-none focus:border-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                      <span className="text-xs text-zinc-400">{contactStatus}</span>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-medium uppercase tracking-[0.14em] bg-white text-black hover:bg-zinc-200 transition-colors cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Compose Email</span>
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            </main>

            {/* Quiet Editorial Footer */}
            <footer className="border-t border-white/12 py-8">
              <div className="max-w-[1400px] mx-auto px-6 lg:px-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
                <div>Sudeep Bhulla · AI &amp; Machine Learning Engineer · Bengaluru, India</div>
                <div className="flex items-center gap-6">
                  <a href="#work" className="hover:text-white transition-colors">Work</a>
                  <a href="#demonstrations" className="hover:text-white transition-colors">Demonstrations</a>
                  <a href="#contact" className="hover:text-white transition-colors">Contact</a>
                </div>
              </div>
            </footer>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
