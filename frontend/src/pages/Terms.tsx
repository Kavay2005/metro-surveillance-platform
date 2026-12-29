import { Link } from "react-router-dom";
import { CustomIcon } from "../components/CustomIcon";
import { useAppSelector } from "../hooks/storeHooks";
import { APP_BUILD_VERSION, APP_NAME } from "../utils/constants";

const TERMS_SECTIONS = [
  {
    index: "01",
    title: "Authorized Console Access",
    body: "Access to the InfernoGuard AI operations console is restricted to credentialed facility safety personnel and system administrators. Operator accounts must use unique credentials, rotate temporary bootstrap passwords on first authentication, and refrain from sharing session bearer tokens across workstations.",
  },
  {
    index: "02",
    title: "Optical Ingestion & Stream Responsibility",
    body: "Administrators configuring RTSP, HTTP, or local camera endpoints warrant that optical capture within monitored industrial zones complies with applicable workplace notice statutes and facility safety regulations. Stream tickets issued by the console expire automatically and are bound to active operator sessions.",
  },
  {
    index: "03",
    title: "Detection Telemetry & Operational Scope",
    body: "InfernoGuard AI executes automated crowd occupancy estimation, head-count density indexing, and ByteTrack pose-transition fall inference on incoming video frames. Automated alerts are decision-support telemetry for safety personnel and do not replace physical emergency dispatch protocols, certified life-safety hardware, or statutory inspection procedures.",
  },
  {
    index: "04",
    title: "Incident Logging & Audit Accountability",
    body: "Operator actions including alert acknowledgement, false-alarm classification, zone capacity threshold updates, and stream start or stop commands are recorded with operator identifiers and UTC timestamps for facility compliance auditing.",
  },
  {
    index: "05",
    title: "Service Availability & Revisions",
    body: "Edge-cloud telemetry connectivity depends on local network health, camera hardware availability, and WebSocket transport continuity. Facility administrators may update operational policies or suspend external access endpoints at any time.",
  },
];

export default function Terms() {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  return (
    <div className="w-full min-w-0 space-y-6">
      {/* Header Bar */}
      <div className="border border-[#262A2E] bg-[#14171A] rounded-sm p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-1.5 py-0.5 rounded-sm bg-[#1A1E23] border border-[#262A2E] font-mono tabular-nums text-[10px] text-[#D94E1F] uppercase">
              DOC-01
            </span>
            <span className="font-mono tabular-nums text-[11px] text-[#9BA1A6]">
              {APP_NAME} {APP_BUILD_VERSION}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#EDEDEC]">
            Terms of Deployment &amp; Service
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA1A6]">
            Operational terms governing console access, optical stream ingestion, and incident telemetry handling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/privacy"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#1A1E23] border border-[#262A2E] text-xs font-medium text-[#EDEDEC] hover:bg-[#262A2E] transition-colors duration-100"
          >
            <CustomIcon name="lock" size={13} />
            <span>Privacy Policy</span>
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 lg:sticky lg:top-20 border border-[#262A2E] bg-[#14171A] rounded-sm p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9BA1A6]">
            <CustomIcon name="shield" size={14} className="text-[#D94E1F]" />
            <span>Compliance Summary</span>
          </div>
          <dl className="space-y-3 text-xs border-t border-[#262A2E] pt-3">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#9BA1A6]">Effective Build</dt>
              <dd className="font-mono tabular-nums text-[#EDEDEC]">{APP_BUILD_VERSION}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#9BA1A6]">Inference Engines</dt>
              <dd className="font-mono text-[#EDEDEC]">Crowd / Fall Pose</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#9BA1A6]">Stream Auth</dt>
              <dd className="font-mono tabular-nums text-[#EDEDEC]">90s Ticket TTL</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#9BA1A6]">Audit State</dt>
              <dd className="font-mono text-[#86EFAC]">[ENFORCED]</dd>
            </div>
          </dl>
          <p className="text-[11px] leading-relaxed text-[#9BA1A6] border-t border-[#262A2E] pt-3">
            Use of this interface constitutes acceptance of these operational terms by the deploying organization and its authorized console operators.
          </p>
        </aside>

        <section className="lg:col-span-8 border border-[#262A2E] bg-[#14171A] rounded-sm divide-y divide-[#262A2E] min-w-0">
          {TERMS_SECTIONS.map((section) => (
            <article key={section.index} className="p-4 sm:p-6 space-y-2">
              <div className="flex items-baseline gap-3">
                <span className="font-mono tabular-nums text-xs font-semibold text-[#D94E1F] shrink-0">
                  {section.index}
                </span>
                <h2 className="text-sm sm:text-base font-semibold tracking-tight text-[#EDEDEC]">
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
