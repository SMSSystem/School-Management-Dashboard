import { useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { buttonColorFor, isBrandColorUsable } from '@/lib/brandContrast';

const FALLBACK_BUTTON_BG = '#0284c7'; // sky-600

export function BrandApplicator() {
  const { institution } = useAuth();

  useEffect(() => {
    const root = document.documentElement;
    const color = institution?.brandColor;
    const usable = color ? isBrandColorUsable(color) : false;
    // Always set --brand-accent so CSS color-mix() usages (lamaSky, sidebar tints) have a value.
    // Fall back to sky-600 when the brand color is not usable (too light/dark/grey) or absent.
    const brand = usable ? color! : FALLBACK_BUTTON_BG;
    root.style.setProperty('--brand-accent', brand);
    // Buttons carry white text, which needs 4.5:1 (WCAG 1.4.3): the colour is deepened just enough when it falls short
    // (lib/brandContrast.ts). The accent above keeps the school's own colour for tints and the sidebar.
    root.style.setProperty('--brand-button-bg', buttonColorFor(brand));
  }, [institution?.brandColor]);

  return null;
}
