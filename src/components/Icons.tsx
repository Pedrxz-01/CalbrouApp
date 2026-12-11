import React from 'react';

export type IconName =
  | 'home'
  | 'hist'
  | 'new'
  | 'admin'
  | 'edit'
  | 'user'
  | 'clock'
  | 'clip'
  | 'wrench'
  | 'plus'
  | 'shield';

export const BrandLogo: React.FC<{ size: number }> = ({ size }) => (
  <img
    src="/assets/aistudio/_cone_Neon_de_Checkmark_em_C01_09802522.png"
    width={size}
    height={size}
    alt="CheckFlow"
    style={{ borderRadius: '22%', display: 'block' }}
  />
);

export const Icon: React.FC<{ name: IconName; size?: number }> = ({ name, size = 24 }) => {
  const renderPath = () => {
    switch (name) {
      case 'home':
        return <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" />;
      case 'hist':
        return (
          <>
            <path d="M7 3h8l4 4v14H7z" />
            <path d="M15 3v4h4M10 12h6M10 16h6" />
          </>
        );
      case 'new':
        return (
          <>
            <rect x="6" y="4" width="12" height="17" rx="2" />
            <path d="M9.5 4V3h5v1M12 10v7M8.5 13.5h7" />
          </>
        );
      case 'admin':
      case 'shield':
        return (
          <>
            <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
            <path d="M9 12l2 2 4-4" />
          </>
        );
      case 'edit':
        return <path d="M4 20l4-1 11-11-3-3L5 16z" />;
      case 'user':
        return (
          <>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
          </>
        );
      case 'clock':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </>
        );
      case 'clip':
        return (
          <>
            <rect x="6" y="4" width="12" height="17" rx="2" />
            <path d="M9.5 4V3h5v1M9 13l2 2 4-4" />
          </>
        );
      case 'wrench':
        return (
          <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" />
        );
      case 'plus':
        return (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v8M8 12h8" />
          </>
        );
    }
  };

  return (
    <span className="ic" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {renderPath()}
      </svg>
    </span>
  );
};
