import React, { useId } from 'react';
import { EngineVariant } from '../../types/simulator';
import { BrandEmblem } from './BrandEmblem';

interface AuthenticSteeringWheelProps {
  variant: EngineVariant;
  rotationDeg: number;
  className?: string;
}

type WheelArchetype =
  | 'PREMIO_WOOD'
  | 'COROLLA_XLI'
  | 'SUPRA_RZ'
  | 'EK9_MOMO'
  | 'S2000_AP'
  | 'MUSTANG_S550'
  | 'AMG_W204'
  | 'F250_KING_RANCH'
  | 'GOLF_GTI_TDI'
  | 'GTR_R35'
  | 'BMW_E46_M3'
  | 'WRX_STI_MOMO'
  | 'RX7_FD_NARDI';

function getWheelArchetype(variant: EngineVariant): WheelArchetype {
  switch (variant) {
    case '1ZZ-FE':
    case '1ZZ-FE-4WD':
    case '1AZ-FSE':
    case '1NZ-FE':
      return 'PREMIO_WOOD';
    case '2NZ-FE':
      return 'COROLLA_XLI';
    case '2JZ-GTE':
      return 'SUPRA_RZ';
    case 'B16B-VTEC':
      return 'EK9_MOMO';
    case 'F20C-VTEC':
      return 'S2000_AP';
    case 'COYOTE-V8':
      return 'MUSTANG_S550';
    case 'M156-V8':
      return 'AMG_W204';
    case 'POWERSTROKE-V8':
      return 'F250_KING_RANCH';
    case '2.0-TDI':
      return 'GOLF_GTI_TDI';
    case 'VR38-V6TT':
      return 'GTR_R35';
    case 'S54-I6':
      return 'BMW_E46_M3';
    case 'EJ257-BOXER':
      return 'WRX_STI_MOMO';
    case '13B-ROTARY':
      return 'RX7_FD_NARDI';
    case '1LR-V10':
      return 'GTR_R35';
    case 'F140-V12':
      return 'AMG_W204';
    case 'ACTROS-OM471':
    case 'VOLVO-D16':
    case 'SCANIA-V8':
    case 'CUMMINS-ISX':
    case 'MAN-TGX-D26':
      return 'F250_KING_RANCH';
    case 'CD70-SINGLE':
      return 'EK9_MOMO';
    case 'HARLEY-VTWIN':
      return 'MUSTANG_S550';
    case 'HAYABUSA-1340':
    case 'R1-CROSSPLANE':
    case 'NINJA-ZX10R':
    case 'DUCATI-V4':
      return 'GTR_R35';
  }
}

export const AuthenticSteeringWheel: React.FC<AuthenticSteeringWheelProps> = ({
  variant,
  rotationDeg,
  className = 'w-full h-full',
}) => {
  const uid = useId().replace(/:/g, '');
  const arch = getWheelArchetype(variant);
  const isFlatBottom = arch === 'AMG_W204' || arch === 'GOLF_GTI_TDI';

  // Flat-bottom outer rim path vs round wheel path (in 120x120 viewBox, R=45 centered at 60,60)
  const rimPath = isFlatBottom
    ? 'M 60 15 A 45 45 0 1 1 32 95.3 Q 60 98.5 88 95.3 A 45 45 0 1 1 60 15 Z'
    : 'M 60 15 A 45 45 0 1 1 59.99 15 Z';

  // Badge sizing tuned per wheel center pad
  const emblemSize =
    arch === 'F250_KING_RANCH'
      ? 26
      : arch === 'PREMIO_WOOD' || arch === 'COROLLA_XLI' || arch === 'BMW_E46_M3' || arch === 'GOLF_GTI_TDI'
      ? 27
      : arch === 'WRX_STI_MOMO' || arch === 'RX7_FD_NARDI'
      ? 24
      : 28;

  return (
    <div
      className={`relative flex items-center justify-center pointer-events-none ${className}`}
      style={{
        transform: `rotate(${rotationDeg.toFixed(1)}deg)`,
      }}
    >
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.9)]"
      >
        <defs>
          {/* Toyota Premio Burled Mahogany Walnut Wood */}
          <linearGradient id={`wood-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9a441a" />
            <stop offset="28%" stopColor="#5b2209" />
            <stop offset="56%" stopColor="#b05221" />
            <stop offset="82%" stopColor="#4c1c07" />
            <stop offset="100%" stopColor="#853714" />
          </linearGradient>

          {/* Satin Brushed Silver Spokes (Mustang, AMG, Golf, F-250, GT-R) */}
          <linearGradient id={`silver-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="45%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          {/* Dark Gunmetal / Charcoal Spokes */}
          <linearGradient id={`gunmetal-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#333944" />
            <stop offset="50%" stopColor="#1e232c" />
            <stop offset="100%" stopColor="#0f1218" />
          </linearGradient>

          {/* King Ranch Java Saddle Brown Leather */}
          <linearGradient id={`java-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5a3626" />
            <stop offset="55%" stopColor="#422519" />
            <stop offset="100%" stopColor="#2c170f" />
          </linearGradient>

          {/* Alcantara Suede Side Grips (AMG C63 & BMW M3) */}
          <linearGradient id={`alcantara-${uid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6b7280" />
            <stop offset="50%" stopColor="#4b5563" />
            <stop offset="100%" stopColor="#374151" />
          </linearGradient>
        </defs>

        {/* 1. OUTER STEERING WHEEL RIM */}
        {arch === 'PREMIO_WOOD' ? (
          <>
            {/* Dark taupe leather base rim */}
            <path d={rimPath} fill="none" stroke="#2c2a29" strokeWidth="12.5" />
            {/* Signature Premio Walnut Top Arc (10 to 2 o'clock) */}
            <path
              d="M 22 36 A 45 45 0 0 1 98 36"
              fill="none"
              stroke={`url(#wood-${uid})`}
              strokeWidth="12.5"
              strokeLinecap="butt"
            />
            {/* Signature Premio Walnut Bottom Arc (7 to 5 o'clock) */}
            <path
              d="M 94 88 A 45 45 0 0 1 26 88"
              fill="none"
              stroke={`url(#wood-${uid})`}
              strokeWidth="12.5"
              strokeLinecap="butt"
            />
            {/* Clearcoat gloss highlight */}
            <path
              d={rimPath}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.2"
            />
          </>
        ) : arch === 'F250_KING_RANCH' ? (
          <>
            {/* King Ranch thick Java Brown leather rim */}
            <path d={rimPath} fill="none" stroke={`url(#java-${uid})`} strokeWidth="13.5" />
            <path
              d={rimPath}
              fill="none"
              stroke="rgba(232,188,150,0.28)"
              strokeWidth="1.3"
            />
          </>
        ) : arch === 'AMG_W204' ? (
          <>
            {/* Perforated black leather flat-bottom base */}
            <path d={rimPath} fill="none" stroke="#16181e" strokeWidth="13" />
            {/* Signature C63 AMG Charcoal Alcantara Left & Right Grips */}
            <path
              d="M 20 40 A 45 45 0 0 0 21 82"
              fill="none"
              stroke={`url(#alcantara-${uid})`}
              strokeWidth="13.2"
              strokeLinecap="round"
            />
            <path
              d="M 100 40 A 45 45 0 0 1 99 82"
              fill="none"
              stroke={`url(#alcantara-${uid})`}
              strokeWidth="13.2"
              strokeLinecap="round"
            />
            {/* 12 o'clock AMG Motorsport stripe */}
            <rect x="57.5" y="8.5" width="5" height="13" rx="1.2" fill="#e11d48" />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
          </>
        ) : arch === 'BMW_E46_M3' ? (
          <>
            {/* Ultra-thick E46 M3 Alcantara rim */}
            <path d={rimPath} fill="none" stroke="#2c3038" strokeWidth="14.5" />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.4" />
            {/* Inner M tri-stitching hint */}
            <circle
              cx="60"
              cy="60"
              r="38.2"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="0.9"
              strokeDasharray="3 4"
              opacity="0.7"
            />
          </>
        ) : arch === 'EK9_MOMO' || arch === 'WRX_STI_MOMO' ? (
          <>
            {/* Perforated black leather MOMO rim */}
            <path d={rimPath} fill="none" stroke="#15171c" strokeWidth="13" />
            {/* Iconic Red MOMO inner stitch ring */}
            <circle
              cx="60"
              cy="60"
              r="39"
              fill="none"
              stroke="#ef4444"
              strokeWidth="1.3"
              strokeDasharray="2.5 2.5"
              opacity="0.88"
            />
            {/* Sculpted MOMO 10 & 2 thumb bolsters */}
            <path
              d="M 21 43 Q 27 33 36 27"
              fill="none"
              stroke="#242830"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <path
              d="M 99 43 Q 93 33 84 27"
              fill="none"
              stroke="#242830"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
          </>
        ) : arch === 'GOLF_GTI_TDI' ? (
          <>
            {/* Mk5 GTI/TDI Flat-Bottom thick perforated leather + 10/2 thumb notches */}
            <path d={rimPath} fill="none" stroke="#14171d" strokeWidth="13.5" />
            <path
              d="M 20 42 Q 25 32 34 26"
              fill="none"
              stroke="#232833"
              strokeWidth="14.5"
              strokeLinecap="round"
            />
            <path
              d="M 100 42 Q 95 32 86 26"
              fill="none"
              stroke="#232833"
              strokeWidth="14.5"
              strokeLinecap="round"
            />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
          </>
        ) : arch === 'RX7_FD_NARDI' ? (
          <>
            {/* Classic slim FD3S Nardi leather rim */}
            <path d={rimPath} fill="none" stroke="#18191e" strokeWidth="10.8" />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
          </>
        ) : arch === 'GTR_R35' ? (
          <>
            {/* GT-R R35 leather rim with subtle red 12-o'clock stitch */}
            <path d={rimPath} fill="none" stroke="#161920" strokeWidth="12.8" />
            <rect x="57.5" y="9" width="5" height="12" rx="1.2" fill="#dc2626" />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
          </>
        ) : (
          <>
            {/* Standard contoured black/charcoal leather rim (Supra, S2000, Mustang) */}
            <path d={rimPath} fill="none" stroke="#181b22" strokeWidth="12.5" />
            <path d={rimPath} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.1" />
          </>
        )}

        {/* 2. AUTHENTIC SPOKES & AIRBAG CENTER HUB PER CAR */}
        {arch === 'PREMIO_WOOD' && (
          <g>
            {/* Thick curved gray-taupe Premio 3-spoke body */}
            <path
              d="M 17 50 Q 34 45 45 48 L 75 48 Q 86 45 103 50 L 101 66 Q 82 67 74 75 L 68 102 L 52 102 L 46 75 Q 38 67 19 66 Z"
              fill="#46484c"
              stroke="#242528"
              strokeWidth="1.4"
            />
            {/* Premio rounded triangular/trapezoid airbag cover */}
            <path
              d="M 38 44 Q 60 36 82 44 Q 87 58 76 74 Q 60 83 44 74 Q 33 58 38 44 Z"
              fill="#55585e"
              stroke="#2f3237"
              strokeWidth="1.5"
            />
            <circle cx="60" cy="59" r="15" fill="#474a50" stroke="#717680" strokeWidth="1" />
          </g>
        )}

        {arch === 'COROLLA_XLI' && (
          <g>
            {/* 2012 Corolla E140 3-Spoke Charcoal Wheel with Satin Silver Lower Trim */}
            <path
              d="M 16 51 Q 34 47 45 49 L 75 49 Q 86 47 104 51 L 101 66 Q 82 68 74 75 L 67 102 L 53 102 L 46 75 Q 38 68 19 66 Z"
              fill="#272a30"
              stroke="#14161a"
              strokeWidth="1.4"
            />
            {/* Signature Corolla Silver Twin Lower Spoke Trim Accents */}
            <path
              d="M 52 75 L 55.5 101 L 58.2 101 L 57.5 78 Z M 68 75 L 64.5 101 L 61.8 101 L 62.5 78 Z"
              fill={`url(#silver-${uid})`}
              opacity="0.72"
            />
            {/* Trapezoidal Toyota Corolla Airbag Cover */}
            <path
              d="M 37 45 Q 60 38 83 45 Q 87 60 75 75 Q 60 83 45 75 Q 33 60 37 45 Z"
              fill="#2e323a"
              stroke="#191c22"
              strokeWidth="1.5"
            />
            <circle cx="60" cy="59" r="14.5" fill="#23262d" stroke="#525866" strokeWidth="0.9" />
          </g>
        )}

        {arch === 'SUPRA_RZ' && (
          <g>
            {/* 1998 Supra RZ thick contoured 3 spokes with twin thumb ears */}
            <path
              d="M 16 53 L 40 48 L 80 48 L 104 53 L 102 68 L 72 72 L 66 103 L 54 103 L 48 72 L 18 68 Z"
              fill={`url(#gunmetal-${uid})`}
              stroke="#3b414c"
              strokeWidth="1.3"
            />
            {/* Wide flared Supra triangular airbag pad */}
            <path
              d="M 32 45 Q 60 37 88 45 Q 90 61 77 75 L 65 89 Q 60 92 55 89 L 43 75 Q 30 61 32 45 Z"
              fill="#262930"
              stroke="#474d59"
              strokeWidth="1.5"
            />
          </g>
        )}

        {arch === 'EK9_MOMO' && (
          <g>
            {/* Civic Type R EK9 MOMO wide 3-spoke */}
            <path
              d="M 16 50 Q 34 45 45 47 L 75 47 Q 86 45 104 50 L 102 66 Q 86 70 72 78 L 69 102 L 51 102 L 48 78 Q 34 70 18 66 Z"
              fill="#23262e"
              stroke="#3f4450"
              strokeWidth="1.3"
            />
            {/* MOMO rounded shield airbag cover */}
            <path
              d="M 34 46 Q 60 36 86 46 Q 90 63 75 79 Q 60 86 45 79 Q 30 63 34 46 Z"
              fill="#2b2f38"
              stroke="#4b515e"
              strokeWidth="1.5"
            />
            <circle cx="60" cy="59" r="14.5" fill="#1d2028" stroke="#dc2626" strokeWidth="1.1" />
          </g>
        )}

        {arch === 'S2000_AP' && (
          <g>
            {/* S2000 Y-spokes + lower right Cruise Control pod */}
            <path
              d="M 16 54 L 44 50 L 76 50 L 104 54 L 102 67 L 73 71 L 67 103 L 53 103 L 47 71 L 18 67 Z"
              fill="#252932"
              stroke="#424854"
              strokeWidth="1.3"
            />
            {/* S2000 Signature Cruise Pod at 4:30 spoke */}
            <rect
              x="77"
              y="69"
              width="10"
              height="16"
              rx="2.5"
              transform="rotate(-22 82 77)"
              fill="#111318"
              stroke="#64748b"
              strokeWidth="1"
            />
            <circle cx="81" cy="74" r="1.3" fill="#cbd5e1" />
            <circle cx="83" cy="80" r="1.3" fill="#cbd5e1" />
            {/* Round S2000 center airbag horn pad */}
            <circle cx="60" cy="59" r="21" fill="#1e222a" stroke="#525866" strokeWidth="1.8" />
            <circle cx="60" cy="59" r="14" fill="#15181e" stroke="#64748b" strokeWidth="0.9" />
          </g>
        )}

        {arch === 'MUSTANG_S550' && (
          <g>
            {/* Mustang S550 deep-dish spokes */}
            <path
              d="M 16 51 L 44 51 L 76 51 L 104 51 L 102 68 L 73 70 L 69 102 L 51 102 L 47 70 L 18 68 Z"
              fill="#1b1e24"
              stroke="#3b404c"
              strokeWidth="1.2"
            />
            {/* S550 Brushed Silver U-Trim on Bottom Spoke */}
            <path
              d="M 50 75 L 54 102 L 58 102 L 56 80 L 64 80 L 62 102 L 66 102 L 70 75 Z"
              fill={`url(#silver-${uid})`}
            />
            {/* Left & Right Multi-function Switch Pods */}
            <rect x="23" y="53.5" width="14" height="12" rx="2.5" fill="#111318" stroke="#475569" strokeWidth="0.9" />
            <rect x="83" y="53.5" width="14" height="12" rx="2.5" fill="#111318" stroke="#475569" strokeWidth="0.9" />
            {/* Iconic Round Chrome-Ringed Mustang Center Airbag */}
            <circle cx="60" cy="60" r="20.5" fill="#161920" stroke="#cbd5e1" strokeWidth="2.1" />
            <circle cx="60" cy="60" r="15.5" fill="#0d1016" stroke="#64748b" strokeWidth="0.9" />
          </g>
        )}

        {arch === 'AMG_W204' && (
          <g>
            {/* Signature AMG Silver Twin-Arm 9/3 & Wide Split Bottom Metallic Frame */}
            <path
              d="M 17 51 L 44 52 L 76 52 L 103 51 L 101 66 L 73 68 L 69 95 L 62 95 L 62 79 L 58 79 L 58 95 L 51 95 L 47 68 L 19 66 Z"
              fill={`url(#silver-${uid})`}
              stroke="#334155"
              strokeWidth="1.2"
            />
            {/* AMG Thumb Switch Clusters on Silver Arms */}
            <rect x="22" y="54" width="13" height="9" rx="2" fill="#111827" stroke="#64748b" strokeWidth="0.8" />
            <rect x="85" y="54" width="13" height="9" rx="2" fill="#111827" stroke="#64748b" strokeWidth="0.8" />
            {/* Circular AMG Center Airbag Hub */}
            <circle cx="60" cy="59" r="19" fill="#171a21" stroke="#94a3b8" strokeWidth="1.8" />
            <circle cx="60" cy="59" r="15" fill="#0f1218" stroke="#475569" strokeWidth="0.9" />
          </g>
        )}

        {arch === 'F250_KING_RANCH' && (
          <g>
            {/* Heavy-duty Truck Left/Right Upper Spokes + Wide Brushed Silver U-Yoke */}
            <path
              d="M 16 50 L 42 49 L 78 49 L 104 50 L 102 68 L 76 70 L 72 103 L 48 103 L 44 70 L 18 68 Z"
              fill={`url(#java-${uid})`}
              stroke="#24120b"
              strokeWidth="1.2"
            />
            {/* Signature Super Duty Wide Brushed Silver Lower U-Spoke Trim */}
            <path
              d="M 38 69 L 47 103 L 55 103 L 50 79 L 70 79 L 65 103 L 73 103 L 82 69 Z"
              fill={`url(#silver-${uid})`}
              stroke="#475569"
              strokeWidth="0.9"
            />
            {/* Ford Truck Left & Right Cruise/Sync D-Pads */}
            <rect x="20" y="52.5" width="15" height="13" rx="2.5" fill="#1c1410" stroke="#855844" strokeWidth="0.9" />
            <rect x="85" y="52.5" width="15" height="13" rx="2.5" fill="#1c1410" stroke="#855844" strokeWidth="0.9" />
            {/* Wide King Ranch Rectangular-Rounded Java Brown Airbag */}
            <rect x="37" y="43" width="46" height="33" rx="11" fill={`url(#java-${uid})`} stroke="#7c523e" strokeWidth="1.5" />
            <line x1="40" y1="67" x2="80" y2="67" stroke="#cbd5e1" strokeWidth="1.3" opacity="0.65" />
          </g>
        )}

        {arch === 'GOLF_GTI_TDI' && (
          <g>
            {/* VW Golf Mk5 3-Spoke Flat-Bottom */}
            <path
              d="M 16 50 L 42 48 L 78 48 L 104 50 L 102 66 L 73 72 L 69 96 L 51 96 L 47 72 L 18 66 Z"
              fill="#1b1e25"
              stroke="#3b404c"
              strokeWidth="1.2"
            />
            {/* Brushed Aluminum Bottom Spoke Insert */}
            <rect x="52.5" y="79" width="15" height="16" rx="2" fill={`url(#silver-${uid})`} stroke="#475569" strokeWidth="0.8" />
            <rect x="55" y="84" width="10" height="5" rx="1" fill="#1e293b" />
            {/* Left & Right 3-Button Thumb Pods */}
            <rect x="22" y="53" width="14" height="10" rx="2" fill="#101218" stroke="#475569" strokeWidth="0.8" />
            <rect x="84" y="53" width="14" height="10" rx="2" fill="#101218" stroke="#475569" strokeWidth="0.8" />
            {/* Golf Wide Trapezoidal Airbag Pad */}
            <path
              d="M 35 44 Q 60 39 85 44 Q 87 62 74 77 L 46 77 Q 33 62 35 44 Z"
              fill="#242730"
              stroke="#474d59"
              strokeWidth="1.4"
            />
            <circle cx="60" cy="59" r="14.5" fill="#12151c" stroke="#cbd5e1" strokeWidth="1.2" />
          </g>
        )}

        {arch === 'GTR_R35' && (
          <g>
            {/* GT-R R35 3-Spoke with Gunmetal/Silver V-Trim Flanks */}
            <path
              d="M 16 51 L 42 50 L 78 50 L 104 51 L 102 67 L 73 71 L 68 103 L 52 103 L 47 71 L 18 67 Z"
              fill="#1c1f26"
              stroke="#3e4450"
              strokeWidth="1.2"
            />
            {/* Silver/Titanium R35 Spoke Trim Wings */}
            <path
              d="M 33 52 L 44 52 L 47 68 L 57 102 L 52 102 L 41 69 Z M 87 52 L 76 52 L 73 68 L 63 102 L 68 102 L 79 69 Z"
              fill={`url(#silver-${uid})`}
            />
            {/* Black Multi-Function Pods */}
            <rect x="22" y="53" width="11" height="11" rx="2" fill="#101217" stroke="#475569" strokeWidth="0.8" />
            <rect x="87" y="53" width="11" height="11" rx="2" fill="#101217" stroke="#475569" strokeWidth="0.8" />
            {/* R35 Round Airbag Hub */}
            <circle cx="60" cy="59" r="19" fill="#1c2028" stroke="#64748b" strokeWidth="1.6" />
          </g>
        )}

        {arch === 'BMW_E46_M3' && (
          <g>
            {/* BMW E46 M3 Wide Sculpted Horizontal Arms + Iconic Twin-Prong Split Bottom Spoke */}
            <path
              d="M 17 50 Q 34 49 44 51 L 76 51 Q 86 49 103 50 L 101 66 L 76 68 L 71 102 L 63 102 L 62 79 L 58 79 L 57 102 L 49 102 L 44 68 L 19 66 Z"
              fill="#20242c"
              stroke="#3d434f"
              strokeWidth="1.3"
            />
            {/* E46 Round Airbag Pad */}
            <circle cx="60" cy="59" r="20" fill="#232730" stroke="#4b515e" strokeWidth="1.8" />
            {/* Tiny M Tri-color badge on bottom spoke */}
            <rect x="57" y="88" width="6" height="3" rx="0.6" fill="#0284c7" />
            <rect x="59" y="88" width="2" height="3" fill="#1d4ed8" />
            <rect x="61" y="88" width="2" height="3" fill="#dc2626" />
          </g>
        )}

        {arch === 'WRX_STI_MOMO' && (
          <g>
            {/* 2006 Hawkeye STI MOMO Thick Clean 3-Spoke (no thumb buttons) */}
            <path
              d="M 16 50 L 42 47 L 78 47 L 104 50 L 102 68 L 75 74 L 69 102 L 51 102 L 45 74 L 18 68 Z"
              fill="#22252d"
              stroke="#3b404c"
              strokeWidth="1.3"
            />
            {/* Wide Triangular STI MOMO Airbag Pad */}
            <path
              d="M 32 45 Q 60 37 88 45 Q 90 61 76 76 Q 60 85 44 76 Q 30 61 32 45 Z"
              fill="#2a2d36"
              stroke="#474c57"
              strokeWidth="1.5"
            />
            <circle cx="60" cy="58" r="14.5" fill="#1a1d24" stroke="#f43f5e" strokeWidth="1" />
          </g>
        )}

        {arch === 'RX7_FD_NARDI' && (
          <g>
            {/* Minimalist FD3S Nardi / Efini 3-Spoke */}
            <path
              d="M 16 52 L 43 49 L 77 49 L 104 52 L 102 66 L 73 72 L 66 103 L 54 103 L 47 72 L 18 66 Z"
              fill="#202228"
              stroke="#3b3f4a"
              strokeWidth="1.2"
            />
            <path
              d="M 35 46 Q 60 39 85 46 Q 87 61 74 75 Q 60 84 46 75 Q 33 61 35 46 Z"
              fill="#26282f"
              stroke="#474b56"
              strokeWidth="1.4"
            />
          </g>
        )}
      </svg>

      {/* Authentic Brand Crest Centered Inside Steering Wheel Hub */}
      <div className="absolute inset-0 flex items-center justify-center">
        <BrandEmblem variant={variant} size={emblemSize} />
      </div>
    </div>
  );
};
