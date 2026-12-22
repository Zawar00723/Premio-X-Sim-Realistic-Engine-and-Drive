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
    case 'ACTROS-OM471':
      return {
        brandName: 'Mercedes-Benz',
        shortLabel: 'ACTROS',
        stripeColor: '#38bdf8',
        accentColor: '#e2e8f0',
      };
    case 'VOLVO-D16':
      return {
        brandName: 'Volvo',
        shortLabel: 'FH16 750',
        stripeColor: '#22d3ee',
        accentColor: '#60a5fa',
      };
    case 'SCANIA-V8':
      return {
        brandName: 'Scania',
        shortLabel: 'S 770 V8',
        stripeColor: '#ef4444',
        accentColor: '#f59e0b',
      };
    case 'CUMMINS-ISX':
      return {
        brandName: 'Kenworth',
        shortLabel: 'ISX15',
        stripeColor: '#f59e0b',
        accentColor: '#ef4444',
      };
    case 'MAN-TGX-D26':
      return {
        brandName: 'MAN',
        shortLabel: 'TGX 520',
        stripeColor: '#f43f5e',
        accentColor: '#cbd5e1',
      };
    case 'CD70-SINGLE':
      return {
        brandName: 'Honda',
        shortLabel: 'CD 70',
        stripeColor: '#ef4444',
        accentColor: '#f8fafc',
      };
    case 'HARLEY-VTWIN':
      return {
        brandName: 'Harley-Davidson',
        shortLabel: 'FAT BOY',
        stripeColor: '#f97316',
        accentColor: '#d4d4d8',
      };
    case 'HAYABUSA-1340':
      return {
        brandName: 'Suzuki',
        shortLabel: 'HAYABUSA',
        stripeColor: '#f97316',
        accentColor: '#f8fafc',
      };
    case 'R1-CROSSPLANE':
      return {
        brandName: 'Yamaha',
        shortLabel: 'YZF-R1',
        stripeColor: '#3b82f6',
        accentColor: '#60a5fa',
      };
    case 'NINJA-ZX10R':
      return {
        brandName: 'Kawasaki',
        shortLabel: 'ZX-10R',
        stripeColor: '#84cc16',
        accentColor: '#a3e635',
      };
    case 'DUCATI-V4':
      return {
        brandName: 'Ducati',
        shortLabel: 'V4 S',
        stripeColor: '#ef4444',
        accentColor: '#f8fafc',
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

    // MERCEDES-BENZ ACTROS: Classic Three-Pointed Star Ring
    case 'ACTROS-OM471':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Mercedes-Benz Actros emblem">
          <circle cx="20" cy="20" r="18" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.2" />
          <path d="M20 4.5 L22.1 18.4 L33.6 27.6 L20 22.1 L6.4 27.6 L17.9 18.4 Z" fill="#e2e8f0" />
        </svg>
      );

    // VOLVO FH16: Iron Mark Roundel
    case 'VOLVO-D16':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Volvo emblem">
          <line x1="29" y1="11" x2="36" y2="4" stroke="#e2e8f0" strokeWidth="2.8" strokeLinecap="round" />
          <polyline points="30,4 36,4 36,10" fill="none" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="19" cy="21" r="14.5" fill="#1e3a8a" stroke="#e2e8f0" strokeWidth="2.4" />
          <rect x="6" y="17.5" width="26" height="7" rx="1.2" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1" />
          <text x="19" y="23.2" textAnchor="middle" fill="#f8fafc" fontSize="6.6" fontWeight="900" letterSpacing="0.8">VOLVO</text>
        </svg>
      );

    // SCANIA S 770 V8: Crimson Crowned Shield
    case 'SCANIA-V8':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Scania V8 emblem">
          <circle cx="20" cy="20" r="18" fill="#1e293b" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="20" cy="20" r="12.5" fill="#991b1b" stroke="#f59e0b" strokeWidth="1.4" />
          <text x="20" y="24" textAnchor="middle" fill="#fef3c7" fontSize="11" fontWeight="900" fontStyle="italic">V8</text>
        </svg>
      );

    // KENWORTH W900L CUMMINS ISX15: Classic Crimson Shield
    case 'CUMMINS-ISX':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Kenworth Cummins emblem">
          <circle cx="20" cy="20" r="18" fill="#1c1917" stroke="#f59e0b" strokeWidth="2" />
          <rect x="8" y="12" width="24" height="16" rx="4" fill="#b91c1c" />
          <text x="20" y="23.5" textAnchor="middle" fill="#fef3c7" fontSize="9.5" fontWeight="900" letterSpacing="0.8">KW</text>
        </svg>
      );

    // MAN TGX: Bold Chrome Lion Crest
    case 'MAN-TGX-D26':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="MAN TGX emblem">
          <rect x="3" y="8" width="34" height="24" rx="5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.8" />
          <text x="20" y="24.5" textAnchor="middle" fill="#f8fafc" fontSize="11.5" fontWeight="900" letterSpacing="1.2">MAN</text>
          <rect x="7" y="27" width="26" height="2.2" fill="#e11d48" />
        </svg>
      );

    // HONDA CD 70: Iconic Red Wing Badge
    case 'CD70-SINGLE':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Honda CD 70 emblem">
          <circle cx="20" cy="20" r="18" fill="#b91c1c" stroke="#f8fafc" strokeWidth="2" />
          <text x="20" y="19" textAnchor="middle" fill="#f8fafc" fontSize="7.5" fontWeight="900" letterSpacing="0.6">CD</text>
          <text x="20" y="29" textAnchor="middle" fill="#fef08a" fontSize="11" fontWeight="900">70</text>
        </svg>
      );

    // HARLEY-DAVIDSON: Bar & Shield
    case 'HARLEY-VTWIN':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Harley-Davidson emblem">
          <path d="M9 10 L31 10 L30 24 L20 33 L10 24 Z" fill="#18181b" stroke="#f97316" strokeWidth="2.2" />
          <rect x="3" y="16" width="34" height="8" rx="1.5" fill="#f97316" stroke="#18181b" strokeWidth="1.2" />
          <text x="20" y="22.3" textAnchor="middle" fill="#18181b" fontSize="6.4" fontWeight="900" letterSpacing="0.5">H-D</text>
        </svg>
      );

    // SUZUKI HAYABUSA: Crimson 'S'
    case 'HAYABUSA-1340':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Suzuki Hayabusa emblem">
          <circle cx="20" cy="20" r="18" fill="#111827" stroke="#f97316" strokeWidth="2" />
          <text x="20" y="27" textAnchor="middle" fill="#ef4444" fontSize="22" fontWeight="900" fontStyle="italic">S</text>
        </svg>
      );

    // YAMAHA YZF-R1: Tuning Fork Roundel
    case 'R1-CROSSPLANE':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Yamaha R1 emblem">
          <circle cx="20" cy="20" r="18" fill="#1d4ed8" stroke="#f8fafc" strokeWidth="2" />
          <text x="20" y="26" textAnchor="middle" fill="#f8fafc" fontSize="15" fontWeight="900" fontStyle="italic">R1</text>
        </svg>
      );

    // KAWASAKI NINJA ZX-10R: Lime Green KRT Badge
    case 'NINJA-ZX10R':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Kawasaki Ninja emblem">
          <circle cx="20" cy="20" r="18" fill="#14532d" stroke="#84cc16" strokeWidth="2.2" />
          <text x="20" y="25" textAnchor="middle" fill="#a3e635" fontSize="12.5" fontWeight="900" fontStyle="italic">ZX</text>
        </svg>
      );

    // DUCATI PANIGALE V4 S: Corsa Rosso Shield
    case 'DUCATI-V4':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-label="Ducati V4 emblem">
          <path d="M9 7 L31 7 L30 23 Q20 34 20 34 Q20 34 10 23 Z" fill="#dc2626" stroke="#f8fafc" strokeWidth="2" />
          <text x="20" y="23" textAnchor="middle" fill="#f8fafc" fontSize="11.5" fontWeight="900" fontStyle="italic">V4</text>
        </svg>
      );
  }
};
