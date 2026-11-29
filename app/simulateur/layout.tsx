import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

// Polices hébergées avec le site (aucun appel à Google : plus rapide et plus respectueux de la vie privée)
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './simulateur.css';

export const metadata: Metadata = {
  title: 'Simulateur de commandement · FFSS 41',
  description: 'Entraînement des responsables de dispositifs prévisionnels de secours, du chef d’équipe au DDS.',
};

export const viewport: Viewport = {
  themeColor: '#0f1e2e',
};

// Le simulateur garde sa propre apparence « salle de commandement »
export default function LayoutSimulateur({ children }: { children: ReactNode }) {
  return <div className="simulateur-zone font-sans antialiased">{children}</div>;
}
