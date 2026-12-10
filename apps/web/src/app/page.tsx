import {
  KHETRIO_APP_META,
  getSharedHealth,
  type BookingStatus,
  type UserRole,
} from '@khetrio/shared';
import { colors, touchTargets } from '@khetrio/ui-tokens';

const SAMPLE_ROLES: readonly UserRole[] = ['farmer', 'owner', 'coordinator', 'admin'];
const INITIAL_STATUS: BookingStatus = 'pending';

export default function HomePage() {
  const health = getSharedHealth();

  return (
    <main
      className="min-h-screen px-6 py-12"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <header
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.forest900,
            borderColor: colors.forest700,
            color: colors.ivory50,
          }}
        >
          <p className="text-sm font-medium uppercase tracking-wider" style={{ color: colors.gold500 }}>
            Phase 1 Foundation
          </p>
          <h1 className="mt-2 text-3xl font-semibold">{KHETRIO_APP_META.name}</h1>
          <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
            {KHETRIO_APP_META.tagline}
          </p>
        </header>

        <section
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.ivory100,
            borderColor: colors.sage200,
          }}
        >
          <h2 className="text-lg font-semibold">Workspace &amp; Token Verification</h2>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                Shared Package Status
              </dt>
              <dd className="mt-1 text-base font-medium">
                {health.status.toUpperCase()} ({health.service} v{health.version})
              </dd>
            </div>
            <div>
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                Initial Booking State
              </dt>
              <dd className="mt-1 text-base font-medium">{INITIAL_STATUS}</dd>
            </div>
            <div>
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                Supported Languages
              </dt>
              <dd className="mt-1 text-base font-medium">
                {KHETRIO_APP_META.supportedLanguages.join(' / ')}
              </dd>
            </div>
            <div>
              <dt className="text-sm" style={{ color: colors.sage600 }}>
                Touch Target Baseline
              </dt>
              <dd className="mt-1 text-base font-medium">
                Web ≥ {touchTargets.webMinPx}px · Mobile ≥ {touchTargets.mobileMinDp}dp
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-sm" style={{ color: colors.sage600 }}>
            Configured roles: {SAMPLE_ROLES.join(', ')}
          </p>
        </section>
      </div>
    </main>
  );
}

