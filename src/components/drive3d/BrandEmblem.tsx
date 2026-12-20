import React from 'react';
import { EngineVariant } from '../../types/simulator';

export interface BrandMeta {
  brandName: string;
  shortLabel: string;
  stripeColor: string;
  accentColor: string;
}

export function getBrandMeta(variant: EngineVariant): BrandMeta {
  switch (variant) {
    case '1ZZ-FE':
    case '1ZZ-FE-4WD':
    case '1AZ-FSE':
    case '1NZ-FE':
      return {
        brandName: 'Toyota',
        shortLabel: 'PREMIO',
        stripeColor: '#94a3b8',
        accentColor: '#38bdf8',
      };
    case '2NZ-FE':
      return {
        brandName: 'Toyota',
        shortLabel: 'COROLLA',
        stripeColor: '#f97316',
        accentColor: '#fb923c',
      };
    case '2JZ-GTE':
      return {
        brandName: 'Toyota',
        shortLabel: 'SUPRA',
        stripeColor: '#ef4444',
        accentColor: '#f8fafc',
      };
    case 'B16B-VTEC':
      return {
        brandName: 'Honda',
        shortLabel: 'TYPE R',
        stripeColor: '#dc2626',
        accentColor: '#f87171',
      };
    case 'F20C-VTEC':
      return {
        brandName: 'Honda',
        shortLabel: 'S2000',
        stripeColor: '#ef4444',
        accentColor: '#f59e0b',
      };
    case 'COYOTE-V8':
      return {
        brandName: 'Ford Mustang',
        shortLabel: 'GT 5.0',
        stripeColor: '#38bdf8',
        accentColor: '#f59e0b',
      };
    case 'M156-V8':
      return {
        brandName: 'Mercedes-AMG',
        shortLabel: 'C63 AMG',
        stripeColor: '#e2e8f0',
        accentColor: '#cbd5e1',
      };
    case 'POWERSTROKE-V8':
      return {
        brandName: 'Ford',
        shortLabel: 'F-250',
        stripeColor: '#3b82f6',
        accentColor: '#60a5fa',
      };
    case '2.0-TDI':
      return {
        brandName: 'Volkswagen',
        shortLabel: 'GOLF TDI',
        stripeColor: '#ef4444',
        accentColor: '#93c5fd',
      };
    case 'VR38-V6TT':
      return {
        brandName: 'Nissan',
        shortLabel: 'GT-R',
        stripeColor: '#ef4444',
        accentColor: '#f87171',
      };
    case 'S54-I6':
      return {
        brandName: 'BMW M',
        shortLabel: 'M3 E46',
        stripeColor: '#38bdf8',
        accentColor: '#38bdf8',
      };
    case 'EJ257-BOXER':
      return {
        brandName: 'Subaru',
        shortLabel: 'WRX STI',
        stripeColor: '#ec4899',
        accentColor: '#38bdf8',
      };
    case '13B-ROTARY':
      return {
        brandName: 'Mazda',
        shortLabel: 'RX-7',
        stripeColor: '#f97316',
        accentColor: '#fb923c',
      };
    case '1LR-V10':
      return {
        brandName: 'Lexus',
        shortLabel: 'LFA V10',
        stripeColor: '#ef4444',
        accentColor: '#e2e8f0',
      };
    case 'F140-V12':
      return {
        brandName: 'Ferrari',
        shortLabel: '812 V12',
        stripeColor: '#f5c400',
        accentColor: '#dc2626',
      };
  }
}

interface BrandEmblemProps {
  variant: EngineVariant;
  size?: number;
  className?: string;
}

/**
 * Pure vector manufacturer emblem badge matched to all 15 engine/vehicle variants.
 * Renders cleanly inside both the 900-degree steering wheel center boss and HUD/Engine Bay header.
 */
export const BrandEmblem: React.FC<BrandEmblemProps> = ({
  variant,
  size = 32,
  className = '',
}) => {
  switch (variant) {
    // TOYOTA PREMIO & SUPRA RZ: Triple-ellipse silver chrome crest
    case '1ZZ-FE':
    case '1ZZ-FE-4WD':
    case '1AZ-FSE':
    case '1NZ-FE':
    case '2NZ-FE':
    case '2JZ-GTE': {
      const isSupra = variant === '2JZ-GTE';
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Toyota emblem"
        >
          <circle
            cx="20"
            cy="20"
            r="18"
            fill={isSupra ? '#111318' : '#181c24'}
            stroke={isSupra ? '#ef4444' : '#64748b'}
            strokeWidth="1.6"
          />
          {/* Outer Toyota ellipse */}
          <ellipse
            cx="20"
            cy="20"
            rx="13.5"
            ry="9.2"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="2.1"
          />
          {/* Inner vertical T ellipse */}
          <ellipse
            cx="20"
            cy="20.5"
            rx="3.8"
            ry="8.6"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="1.9"
          />
          {/* Inner horizontal crossbar ellipse */}
          <ellipse
            cx="20"
            cy="15.2"
            rx="8.6"
            ry="3.1"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="1.8"
          />
        </svg>
      );
    }

    // HONDA CIVIC TYPE R (EK9): Championship Red JDM H Badge
    case 'B16B-VTEC':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Honda Type R emblem"
        >
          <rect
            x="4"
            y="6"
            width="32"
            height="28"
            rx="6"
            fill="#b91c1c"
            stroke="#e2e8f0"
            strokeWidth="2"
          />
          <path
            d="M11 10.5 L15.5 10.5 L16.2 18.2 L23.8 18.2 L24.5 10.5 L29 10.5 L27.6 29.5 L23.5 29.5 L23.8 22.3 L16.2 22.3 L16.5 29.5 L12.4 29.5 Z"
            fill="#f8fafc"
          />
        </svg>
      );

    // HONDA S2000 (AP1): Brushed aluminum H crest on circular gunmetal boss
    case 'F20C-VTEC':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Honda S2000 emblem"
        >
          <circle cx="20" cy="20" r="18" fill="#181c24" stroke="#94a3b8" strokeWidth="1.8" />
          <rect
            x="8"
            y="9"
            width="24"
            height="22"
            rx="5"
            fill="#0f141d"
            stroke="#cbd5e1"
            strokeWidth="1.6"
          />
          <path
            d="M12.5 12.5 L16 12.5 L16.5 18.5 L23.5 18.5 L24 12.5 L27.5 12.5 L26.5 27.5 L23.3 27.5 L23.5 21.8 L16.5 21.8 L16.7 27.5 L13.5 27.5 Z"
            fill="#e2e8f0"
          />
        </svg>
      );

    // FORD MUSTANG GT 5.0: Chrome Running Pony over Tri-Bar Crest
    case 'COYOTE-V8':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Mustang GT emblem"
        >
          <circle cx="20" cy="20" r="18" fill="#0f131a" stroke="#94a3b8" strokeWidth="1.8" />
          {/* Tri-bar racing stripes */}
          <rect x="13" y="10" width="4" height="20" fill="#dc2626" rx="0.8" />
          <rect x="18" y="10" width="4" height="20" fill="#f8fafc" rx="0.8" />
          <rect x="23" y="10" width="4" height="20" fill="#2563eb" rx="0.8" />
          {/* Chrome galloping Mustang silhouette */}
          <path
            d="M8.5 19.5 C12 17 15.5 16.5 19 17 C22.5 15.2 26 14.5 30 15.2 L32 16.8 L29 18 C27 18.6 25.2 20.5 26 23 L23.5 23.2 L22 20.2 L16.8 20.6 L14 23.6 L11.5 23 L14.5 19.6 L9 20.8 Z"
            fill="#e2e8f0"
            stroke="#0f172a"
            strokeWidth="0.8"
          />
        </svg>
      );

    // MERCEDES-AMG C63: Brushed Three-Pointed Star Ring
    case 'M156-V8':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Mercedes-AMG emblem"
        >
          <circle cx="20" cy="20" r="18" fill="#0d1118" stroke="#e2e8f0" strokeWidth="2.2" />
          <circle cx="20" cy="20" r="14.5" fill="none" stroke="#94a3b8" strokeWidth="0.9" />
          {/* Precision 3-pointed star */}
          <path
            d="M20 4.5 L22.1 18.4 L33.6 27.6 L20 22.1 L6.4 27.6 L17.9 18.4 Z"
            fill="#e2e8f0"
            stroke="#475569"
            strokeWidth="0.6"
          />
        </svg>
      );

    // FORD F-250 SUPER DUTY: Classic Ford Blue Oval Crest
    case 'POWERSTROKE-V8':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Ford Blue Oval emblem"
        >
          <ellipse
            cx="20"
            cy="20"
            rx="18"
            ry="10.5"
            fill="#1d4ed8"
            stroke="#e2e8f0"
            strokeWidth="2.2"
          />
          <ellipse
            cx="20"
            cy="20"
            rx="15.5"
            ry="8"
            fill="none"
            stroke="#bfdbfe"
            strokeWidth="0.9"
          />
          <text
            x="20"
            y="23"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="9.5"
            fontStyle="italic"
            fontWeight="800"
            fontFamily="Georgia, serif"
          >
            Ford
          </text>
        </svg>
      );

    // VOLKSWAGEN GOLF 2.0 TDI: Chrome VW Roundel
    case '2.0-TDI':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Volkswagen emblem"
        >
          <circle cx="20" cy="20" r="17.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.2" />
          {/* Top V */}
          <path
            d="M11.5 9.5 L15.5 9.5 L20 19.2 L24.5 9.5 L28.5 9.5 L21.6 22.5 L18.4 22.5 Z"
            fill="#e2e8f0"
          />
          {/* Bottom W */}
          <path
            d="M9.5 14 L13 14 L17.6 26.5 L20 21.5 L22.4 26.5 L27 14 L30.5 14 L24.3 31.5 L21.5 31.5 L20 28.2 L18.5 31.5 L15.7 31.5 Z"
            fill="#cbd5e1"
          />
        </svg>
      );

    // NISSAN GT-R (R35): Metallic & Crimson GT-R Crest
    case 'VR38-V6TT':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Nissan GT-R emblem"
        >
          <path
            d="M7 6 L33 6 L31 28 L20 35 L9 28 Z"
            fill="#141820"
            stroke="#94a3b8"
            strokeWidth="1.8"
          />
          <text
            x="20"
            y="18"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="10.5"
            fontWeight="900"
            fontFamily="Plus Jakarta Sans, sans-serif"
            letterSpacing="0.8"
          >
            GT
          </text>
          <rect x="11" y="20" width="18" height="10.5" rx="2" fill="#dc2626" />
          <text
            x="20"
            y="28.3"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="10"
            fontWeight="900"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            R
          </text>
        </svg>
      );

    // BMW E46 M3: Quartered Blue & White BMW Roundel
    case 'S54-I6':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="BMW M emblem"
        >
          <circle cx="20" cy="20" r="18" fill="#090c12" stroke="#cbd5e1" strokeWidth="1.8" />
          <circle cx="20" cy="20" r="11.5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.1" />
          {/* Top-left & Bottom-right Bavarian blue quadrants */}
          <path d="M20 20 L20 8.5 A11.5 11.5 0 0 0 8.5 20 Z" fill="#0284c7" />
          <path d="M20 20 L31.5 20 A11.5 11.5 0 0 1 20 31.5 Z" fill="#0284c7" />
          <text
            x="20"
            y="7.4"
            textAnchor="middle"
            fill="#e2e8f0"
            fontSize="4.6"
            fontWeight="800"
            letterSpacing="1.2"
          >
            BMW
          </text>
        </svg>
      );

    // SUBARU WRX STI: Deep Metallic Blue 6-Star Pleiades Oval
    case 'EJ257-BOXER':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Subaru STI emblem"
        >
          <ellipse
            cx="20"
            cy="20"
            rx="18"
            ry="11.5"
            fill="#1e3a8a"
            stroke="#cbd5e1"
            strokeWidth="2"
          />
          {/* Primary large 4-point Pleiades star */}
          <path d="M12.5 13 L14 17.5 L18.5 19 L14 20.5 L12.5 25 L11 20.5 L6.5 19 L11 17.5 Z" fill="#f8fafc" />
          {/* Five constellation stars */}
          <path d="M22.5 12 L23.3 14.3 L25.5 15 L23.3 15.7 L22.5 18 L21.7 15.7 L19.5 15 L21.7 14.3 Z" fill="#f8fafc" />
          <path d="M28.5 13.5 L29.2 15.5 L31 16.2 L29.2 16.9 L28.5 18.8 L27.8 16.9 L26 16.2 L27.8 15.5 Z" fill="#f8fafc" />
          <path d="M25.5 18.5 L26.2 20.3 L28 21 L26.2 21.7 L25.5 23.5 L24.8 21.7 L23 21 L24.8 20.3 Z" fill="#f8fafc" />
          <path d="M21 22.5 L21.7 24.3 L23.5 25 L21.7 25.7 L21 27.5 L20.3 25.7 L18.5 25 L20.3 24.3 Z" fill="#f8fafc" />
          <path d="M29.5 21.5 L30.1 23 L31.6 23.6 L30.1 24.2 L29.5 25.7 L28.9 24.2 L27.4 23.6 L28.9 23 Z" fill="#f8fafc" />
          {/* Cherry blossom STI tag */}
          <rect x="23" y="26.5" width="12" height="5.5" rx="1.5" fill="#db2777" />
          <text
            x="29"
            y="30.8"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="4.6"
            fontWeight="900"
          >
            STI
          </text>
        </svg>
      );

    // MAZDA RX-7 (FD3S): Brushed Winged-M / Rotary Crest
    case '13B-ROTARY':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Mazda RX-7 emblem"
        >
          <circle cx="20" cy="20" r="18" fill="#14171f" stroke="#cbd5e1" strokeWidth="1.8" />
          {/* Outer Mazda oval */}
          <ellipse
            cx="20"
            cy="20"
            rx="13.5"
            ry="10.5"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="2"
          />
          {/* Winged M Gullwing emblem */}
          <path
            d="M8.5 16.5 C12.5 16.2 17 18.8 20 24.5 C23 18.8 27.5 16.2 31.5 16.5 L29.8 19.6 C26.5 19.5 23 22 20 27.5 C17 22 13.5 19.5 10.2 19.6 Z"
            fill="#e2e8f0"
          />
          {/* Subtle Wankel rotor triangle */}
          <path
            d="M20 11 L24 17.5 L16 17.5 Z"
            fill="none"
            stroke="#fb923c"
            strokeWidth="1.4"
          />
        </svg>
      );

    // LEXUS LFA: Brushed-Titanium Stylized L Oval
    case '1LR-V10':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Lexus LFA emblem"
        >
          <circle cx="20" cy="20" r="18" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.8" />
          <ellipse cx="20" cy="20" rx="14" ry="9.5" fill="none" stroke="#cbd5e1" strokeWidth="2.1" />
          <path
            d="M20 11.5 L13.5 24.5 Q13 26 15 26 L29 26"
            fill="none"
            stroke="#f8fafc"
            strokeWidth="2.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    // FERRARI 812 SUPERFAST: Giallo Modena Scuderia Shield
    case 'F140-V12':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={className}
          aria-label="Ferrari 812 emblem"
        >
          <path
            d="M8 7 L32 7 L32 21 C32 30 25 34.5 20 36.5 C15 34.5 8 30 8 21 Z"
            fill="#f5c400"
            stroke="#111827"
            strokeWidth="1.8"
          />
          <rect x="9.2" y="8.2" width="7.2" height="3.2" fill="#16a34a" />
          <rect x="16.4" y="8.2" width="7.2" height="3.2" fill="#f8fafc" />
          <rect x="23.6" y="8.2" width="7.2" height="3.2" fill="#dc2626" />
          <text
            x="20"
            y="26.5"
            textAnchor="middle"
            fill="#09090b"
            fontSize="11.5"
            fontWeight="900"
            fontStyle="italic"
          >
            V12
          </text>
        </svg>
      );
  }
};
