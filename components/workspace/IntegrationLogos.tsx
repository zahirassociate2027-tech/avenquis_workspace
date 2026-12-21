'use client';

import React from 'react';
import { IntegrationId } from '@/lib/workspace-data';

export function GmailLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M6 16.2v21.3c0 1.9 1.6 3.5 3.5 3.5H15V23L6 16.2z"
      />
      <path
        fill="#34A853"
        d="M33 41h5.5c1.9 0 3.5-1.6 3.5-3.5V16.2L33 23v18z"
      />
      <path
        fill="#FBBC04"
        d="M33 14.5V23l9-6.8v-4.7c0-3.1-3.5-4.9-6-3L33 14.5z"
      />
      <path fill="#EA4335" d="M15 23v-8.5l9 6.8 9-6.8V23l-9 6.8L15 23z" />
      <path
        fill="#C5221F"
        d="M6 11.5v4.7l9 6.8v-8.5l-3-2.3c-2.5-1.9-6-.1-6 3z"
      />
    </svg>
  );
}

export function GoogleDriveLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 87.3 78" className={className} aria-hidden="true">
      <path
        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8H0c0 1.55.4 3.1 1.2 4.5z"
        fill="#0066DA"
      />
      <path
        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z"
        fill="#00AC47"
      />
      <path
        d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.85 11.5z"
        fill="#EA4335"
      />
      <path
        d="M43.65 25 57.4 1.2C56.05.4 54.5 0 52.9 0H34.4c-1.6 0-3.15.45-4.5 1.2z"
        fill="#00832D"
      />
      <path
        d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
        fill="#2684FC"
      />
      <path
        d="M73.4 26.5 60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#FFBA00"
      />
    </svg>
  );
}

export function GoogleSheetsLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#0F9D58"
        d="M30 4H12c-2.2 0-4 1.8-4 4v32c0 2.2 1.8 4 4 4h24c2.2 0 4-1.8 4-4V14L30 4z"
      />
      <path fill="#87CEAC" d="M30 4v10h10L30 4z" />
      <path
        fill="#FFFFFF"
        d="M15 21v14h18V21H15zm8 12h-6v-3h6v3zm0-5h-6v-3h6v3zm8 5h-6v-3h6v3zm0-5h-6v-3h6v3z"
      />
    </svg>
  );
}

export function GoogleDocsLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M30 4H12c-2.2 0-4 1.8-4 4v32c0 2.2 1.8 4 4 4h24c2.2 0 4-1.8 4-4V14L30 4z"
      />
      <path fill="#A1C2FA" d="M30 4v10h10L30 4z" />
      <path
        fill="#FFFFFF"
        d="M15 23h18v2.5H15V23zm0 5h18v2.5H15V28zm0 5h12v2.5H15V33z"
      />
    </svg>
  );
}

export function GoogleCalendarLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFFFFF" d="M13 13h22v22H13z" />
      <path
        fill="#4285F4"
        d="M35 13V6H11c-2.8 0-5 2.2-5 5v24h7V13h22z"
      />
      <path fill="#FBBC04" d="M35 35V13h7v22h-7z" />
      <path fill="#34A853" d="M13 35h22v7H13v-7z" />
      <path
        fill="#1967D2"
        d="M6 35v2c0 2.8 2.2 5 5 5h2v-7H6z"
      />
      <path fill="#188038" d="M35 35v7h2l5-5v-2h-7z" />
      <path fill="#EA4335" d="M35 42l7-7h-7v7z" />
      <path
        fill="#1967D2"
        d="M35 6v7h7v-2c0-2.8-2.2-5-5-5h-2z"
      />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fill="#4285F4"
        fontSize="14"
        fontWeight="700"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        31
      </text>
    </svg>
  );
}

export function GoogleContactsLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#1A73E8" />
      <circle cx="24" cy="17.5" r="6" fill="#FFFFFF" />
      <path
        fill="#D2E3FC"
        d="M12.2 35.4c2.4-4.7 6.8-7.4 11.8-7.4s9.4 2.7 11.8 7.4C32.8 38.8 28.6 41 24 41s-8.8-2.2-11.8-5.6z"
      />
    </svg>
  );
}

export function TelegramLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#26A5E4" />
      <path
        fill="#FFFFFF"
        d="M34.3 15.1 11.4 23.9c-1.5.6-1.5 1.5-.3 1.9l5.8 1.8 13.6-8.6c.6-.4 1.2-.2.7.2l-11 9.9-.4 5.9c.6 0 .9-.3 1.2-.6l3-2.9 6.2 4.6c1.1.6 1.9.3 2.2-1l4-18.8c.4-1.6-.6-2.4-1.9-1.8z"
      />
    </svg>
  );
}

export function WhatsAppLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#25D366" />
      <path
        fill="#FFFFFF"
        d="M34.4 30.2c-.5-.3-3.1-1.5-3.6-1.7-.5-.2-.8-.3-1.2.3-.4.5-1.4 1.7-1.7 2-.3.4-.6.4-1.2.1-.5-.3-2.2-.8-4.2-2.6-1.6-1.4-2.6-3.1-2.9-3.6-.3-.5 0-.8.2-1.1.2-.2.5-.6.8-.9.3-.3.4-.5.5-.9.2-.4.1-.7 0-1-.1-.3-1.2-2.9-1.6-3.9-.4-1-.9-.9-1.2-.9h-1c-.4 0-.9.1-1.4.7-.5.5-1.8 1.8-1.8 4.4s1.9 5.1 2.1 5.4c.3.4 3.7 5.7 9 7.9 1.3.5 2.2.9 3 1.1 1.3.4 2.4.3 3.3.2 1-.2 3.1-1.3 3.5-2.5.4-1.2.4-2.3.3-2.5-.1-.2-.5-.4-1-.6z"
      />
    </svg>
  );
}

export function CustomWebhookLogo({
  className = 'w-6 h-6',
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect x="4" y="4" width="40" height="40" rx="11" fill="#4F46E5" />
      <path
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.5 18.5 12 24l5.5 5.5M30.5 18.5 36 24l-5.5 5.5M26.5 15.5l-5 17"
      />
    </svg>
  );
}

export function IntegrationBrandLogo({
  id,
  className = 'w-6 h-6',
}: {
  id: IntegrationId;
  className?: string;
}) {
  switch (id) {
    case 'gmail':
      return <GmailLogo className={className} />;
    case 'google-drive':
      return <GoogleDriveLogo className={className} />;
    case 'google-sheets':
      return <GoogleSheetsLogo className={className} />;
    case 'google-docs':
      return <GoogleDocsLogo className={className} />;
    case 'google-calendar':
      return <GoogleCalendarLogo className={className} />;
    case 'google-contacts':
      return <GoogleContactsLogo className={className} />;
    case 'telegram':
      return <TelegramLogo className={className} />;
    case 'whatsapp':
      return <WhatsAppLogo className={className} />;
    case 'custom-webhook':
      return <CustomWebhookLogo className={className} />;
  }
}
