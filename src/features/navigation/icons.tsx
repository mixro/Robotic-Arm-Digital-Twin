import type { ReactNode } from 'react';

/** 24 px line icons for the phone navigation (stroke follows the text colour). */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const ViewIcon = () => (
  <Icon>
    <path d="M12 2.8 20.5 7.5v9L12 21.2 3.5 16.5v-9z" />
    <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9.2" />
  </Icon>
);
export const JogIcon = () => (
  <Icon>
    <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
    <circle cx="16" cy="6" r="2" />
    <circle cx="10" cy="12" r="2" />
    <circle cx="18" cy="18" r="2" />
  </Icon>
);
export const MonitorIcon = () => (
  <Icon>
    <path d="M4.5 17a8 8 0 1 1 15 0" />
    <path d="m12 13 3.5-4" />
    <circle cx="12" cy="13.5" r="1.3" />
    <path d="M4 20h16" />
  </Icon>
);
export const ScenarioIcon = () => (
  <Icon>
    <rect x="3" y="15" width="6" height="5" rx="1" />
    <rect x="15" y="15" width="6" height="5" rx="1" />
    <path d="M6 15V9a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v6" />
    <path d="m15.5 3.5 2.5 2.5-2.5 2.5" />
  </Icon>
);
export const ProgramIcon = () => (
  <Icon>
    <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
    <path d="m7.5 9 2.5 2.5-2.5 2.5M12.5 15h4" />
  </Icon>
);
export const ScriptIcon = () => (
  <Icon>
    <path d="M5 4h14M5 9h8M5 14h5M5 19h4" />
    <path d="m13 18.5.6-2.8 5.6-5.6 2.2 2.2-5.6 5.6z" />
  </Icon>
);
export const GraphsIcon = () => (
  <Icon>
    <path d="M4 4v16h16" />
    <path d="m7 15 3.5-4 3 2.5L19 7" />
  </Icon>
);
export const FaultsIcon = () => (
  <Icon>
    <path d="M10.3 4.2 2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z" />
    <path d="M12 9.5v4M12 17h.01" />
  </Icon>
);
export const LogIcon = () => (
  <Icon>
    <path d="M8 6h12M8 12h12M8 18h12" />
    <path d="M4 6h.01M4 12h.01M4 18h.01" />
  </Icon>
);
export const MoreIcon = () => (
  <Icon>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
export const CollapseIcon = () => (
  <Icon>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
export const LearnIcon = () => (
  <Icon>
    <path d="M12 6.5C10 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.7V4.8C17 4.5 14 5 12 6.5z" />
    <path d="M12 6.5v13.4" />
  </Icon>
);
export const ExplorerIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
    <circle cx="12" cy="12" r="6.5" />
  </Icon>
);
export const LabIcon = () => (
  <Icon>
    <path d="M9 3h6M10 3v6.2L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.2V3" />
    <path d="M7.5 15h9" />
  </Icon>
);
export const SidebarIcon = () => (
  <Icon>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M9 4.5v15" />
  </Icon>
);
