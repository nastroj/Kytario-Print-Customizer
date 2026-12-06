import React from 'react';
import { PrintSettings } from '../types';
import { CoverPageContent } from './CoverPageContent';

interface BackCoverPageProps {
  title: string;
  url?: string;
  shortUrl?: string;
  slug?: string;
  settings: PrintSettings;
}

export function BackCoverPage(props: BackCoverPageProps) {
  return <CoverPageContent variant="back" {...props} />;
}
