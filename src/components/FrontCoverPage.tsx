import React from 'react';
import { PrintSettings } from '../types';
import { CoverPageContent } from './CoverPageContent';

interface FrontCoverPageProps {
  title: string;
  url?: string;
  shortUrl?: string;
  slug?: string;
  settings: PrintSettings;
}

export const DEFAULT_FOOTER_TEXT = '';

export function FrontCoverPage(props: FrontCoverPageProps) {
  return <CoverPageContent variant="front" {...props} />;
}
