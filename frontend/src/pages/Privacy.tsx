import { Link } from "react-router-dom";
import { CustomIcon } from "../components/CustomIcon";
import { useAppSelector } from "../hooks/storeHooks";
import { APP_BUILD_VERSION, APP_NAME } from "../utils/constants";

const PRIVACY_SECTIONS = [
  {
    index: "01",
    title: "Optical Frame Processing Scope",
    body: "Video streams ingested from configured cameras are decoded in memory to run crowd head-count detection and ByteTrack pose state evaluation. Frames are rendered to authorized MJPEG feeds with bounding overlays and are not archived as persistent raw video files by the browser console.",
  },
  {
    index: "02",
    title: "Ephemeral Fall Track Lifecycle",
    body: "Active ByteTrack person track states (NOT_FALL or FALL, track identifier, confidence, and timestamp) are maintained in the ephemeral fall_tracks session table only while a camera stream is active. Stopping or closing a stream immediately clears active session rows for that camera.",
  },
  {
    index: "03",
    title: "Persistent Telemetry Ledger",
    body: "Aggregated zone occupancy metrics including person_count, density_value, density_level, fall_count, and alerts_sent are appended to the detection_histories ledger at fixed 5-second intervals. Historical records do not store biometric templates or facial recognition embeddings.",
  },
  {
    index: "04",
    title: "Operator Session & Local Storage",
    body: "Authentication tokens and operator profile metadata are stored locally in browser storage strictly to authorize REST API calls and authenticated WebSocket telemetry subscriptions. Signing out clears local session credentials immediately.",
  },
  {
    index: "05",
    title: "Retention Governance & Inquiries",
    body: "Data retention schedules for alert logs and historical occupancy metrics are administered by the facility owner operating the InfernoGuard AI deployment. Requests for audit exports or operator account updates should be directed to the designated facility administrator.",
  },
];

export default function Privacy() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Header Bar */}
      <div className="border border-[#262A2E] bg-[#14171A] rounded-sm p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-1.5 py-0.5 rounded-sm bg-[#1A1E23] border border-[#262A2E] font-mono tabular-nums text-[10px] text-[#0F52BA] uppercase">
              DOC-02
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#9BA1A6]">
              {APP_NAME} {APP_BUILD_VERSION}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#EDEDEC]">
            Privacy &amp; Telemetry Retention Policy
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA1A6]">
            Technical specification of optical frame handling, ephemeral track lifecycles, and persistent metric storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          <Link
            to="/terms"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#1A1E23] border border-[#262A2E] text-xs font-medium text-[#EDEDEC] hover:bg-[#262A2E] transition-colors duration-100"
          >
            <CustomIcon name="shield" size={13} />
            <span>Terms of Service</span>
          </Link>
          <Link
            to={isAuthenticated ? "/" : "/login"}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#D94E1F] hover:bg-[#B83E14] text-xs font-medium text-[#EDEDEC] transition-colors duration-100"
          >
            <CustomIcon name={isAuthenticated ? "home" : "user"} size={13} />
            <span>{isAuthenticated ? "Return to Console" : "Operator Sign In"}</span>
          </Link>
        </div>
      </div>

      {/* Asymmetric 2-Column Specification Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        <aside className="lg:col-span-4 lg:sticky lg:top-20 border border-[#262A2E] bg-[#14171A] rounded-sm p-3 min-[320px]:p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9BA1A6] min-w-0">
            <CustomIcon name="lock" size={14} className="text-[#D94E1F]" />
            <span className="break-words">Data Lifecycle Matrix</span>
          </div>
          <dl className="space-y-3 text-xs border-t border-[#262A2E] pt-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
              <dt className="text-[#9BA1A6] min-w-0 break-words">fall_tracks</dt>
              <dd className="font-mono text-[#FCD34D] min-w-0 break-words">Ephemeral (Stream)</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
              <dt className="text-[#9BA1A6] min-w-0 break-words">crowd_density</dt>
              <dd className="font-mono tabular-nums text-[#EDEDEC] min-w-0 break-words">5s Live Snapshot</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
              <dt className="text-[#9BA1A6] min-w-0 break-words">detection_histories</dt>
              <dd className="font-mono text-[#86EFAC] min-w-0 break-words">Persistent Ledger</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
              <dt className="text-[#9BA1A6] min-w-0 break-words">Biometric IDs</dt>
              <dd className="font-mono text-[#EDEDEC] min-w-0 break-words">[NONE STORED]</dd>
            </div>
          </dl>
          <p className="text-[11px] leading-relaxed text-[#9BA1A6] border-t border-[#262A2E] pt-3 break-words">
            All historical telemetry stores numeric occupancy counts and incident transitions without personally identifiable facial signatures.
          </p>
        </aside>

        <section className="lg:col-span-8 border border-[#262A2E] bg-[#14171A] rounded-sm divide-y divide-[#262A2E] min-w-0">
          {PRIVACY_SECTIONS.map((section) => (
            <article key={section.index} className="p-3 min-[320px]:p-4 sm:p-6 space-y-2 min-w-0">
              <div className="flex items-baseline gap-3 min-w-0">
                <span className="font-mono tabular-nums text-xs font-semibold text-[#D94E1F] shrink-0">
                  {section.index}
                </span>
                <h2 className="text-sm sm:text-base font-semibold tracking-tight text-[#EDEDEC] min-w-0 break-words">
                  {section.title}
                </h2>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-[#9BA1A6] pl-0 sm:pl-7 break-words">
                {section.body}
              </p>
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
