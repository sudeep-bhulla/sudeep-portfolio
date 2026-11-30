import { lazy, Suspense } from 'react';
import { ProjectId } from '@/src/data/projects';

const SkyFarmDemo = lazy(() =>
  import('@/src/components/demos/SkyFarmDemo').then((m) => ({
    default: m.SkyFarmDemo,
  }))
);
const MungoDemo = lazy(() =>
  import('@/src/components/demos/MungoDemo').then((m) => ({
    default: m.MungoDemo,
  }))
);
const FraudDemo = lazy(() =>
  import('@/src/components/demos/FraudDemo').then((m) => ({
    default: m.FraudDemo,
  }))
);
const SkyConnectDemo = lazy(() =>
  import('@/src/components/demos/SkyConnectDemo').then((m) => ({
    default: m.SkyConnectDemo,
  }))
);
const EcommerceDemo = lazy(() =>
  import('@/src/components/demos/EcommerceDemo').then((m) => ({
    default: m.EcommerceDemo,
  }))
);
const HeartAnalysisDemo = lazy(() =>
  import('@/src/components/demos/HeartAnalysisDemo').then((m) => ({
    default: m.HeartAnalysisDemo,
  }))
);

function DemoLoadingState({ compact }: { compact: boolean }) {
  return (
    <div
      className={`border border-white/15 bg-[#09090A] flex flex-col items-center justify-center gap-3 text-center px-6 ${
        compact ? 'min-h-[380px]' : 'min-h-[480px]'
      }`}
    >
      <div className="w-8 h-8 border border-white/25 border-t-white rounded-full animate-spin" />
      <div className="text-xs font-mono uppercase tracking-[0.16em] text-zinc-300">
        Loading Interactive 3D Demonstration
      </div>
      <div className="text-[11px] font-mono text-zinc-500">
        Initializing monochrome Three.js scene and analytical dataset
      </div>
    </div>
  );
}

export function ProjectDemoRenderer({
  projectId,
  compact = false,
  fullScreen = false,
}: {
  projectId: ProjectId;
  compact?: boolean;
  fullScreen?: boolean;
}) {
  return (
    <Suspense fallback={<DemoLoadingState compact={compact} />}>
      {(() => {
        switch (projectId) {
          case 'skyfarm':
            return <SkyFarmDemo compact={compact} fullScreen={fullScreen} />;
          case 'mungo':
            return <MungoDemo compact={compact} fullScreen={fullScreen} />;
          case 'fraud-detection':
            return <FraudDemo compact={compact} />;
          case 'skyconnect':
            return <SkyConnectDemo compact={compact} />;
          case 'ecommerce-analytics':
            return <EcommerceDemo compact={compact} />;
          case 'heart-disease':
            return <HeartAnalysisDemo compact={compact} />;
          default:
            return null;
        }
      })()}
    </Suspense>
  );
}
