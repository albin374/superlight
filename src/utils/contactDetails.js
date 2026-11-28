import { useState, useEffect } from 'react';

export const DEFAULT_CONTACT_DETAILS = {
  address: 'Superlight Electricals, Rafi Centre,\nNaif - Deira, Dubai, UAE',
  map_url: 'https://maps.app.goo.gl/obHWpxCkidafsqLu5',
  phone: '+971 43298869',
  phones: ['+971 43298869'],
  whatsapp_number: '+971 54 581 0080',
  email: 'sales1@superlight.ae',
  working_hours: 'Monday - Saturday\n07:00AM - 10:00PM',
  working_hours_note: '(Except Public Holidays)'
};

export function normalizeContactDetails(raw) {
  if (!raw) return DEFAULT_CONTACT_DETAILS;
  const phones = Array.isArray(raw.phones) && raw.phones.length > 0
    ? raw.phones.map((p) => String(p || '').trim()).filter(Boolean)
    : String(raw.phone || '')
        .split(/\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean);

  return {
    ...DEFAULT_CONTACT_DETAILS,
    ...raw,
    phones: phones.length > 0 ? phones : DEFAULT_CONTACT_DETAILS.phones,
    phone: phones.join('\n') || DEFAULT_CONTACT_DETAILS.phone,
    whatsapp_number: (raw.whatsapp_number && String(raw.whatsapp_number).trim()) || DEFAULT_CONTACT_DETAILS.whatsapp_number
  };
}

export async function fetchLatestContactDetails() {
  try {
    const res = await fetch('/api/contact-details', { cache: 'no-store' });
    const data = await res.json();
    if (data.success && data.contactDetails) {
      return normalizeContactDetails(data.contactDetails);
    }
  } catch (e) {
    // Fallback to defaults if offline or server unavailable
  }
  return DEFAULT_CONTACT_DETAILS;
}

export function useContactDetails(refreshTrigger = true) {
  const [contactDetails, setContactDetails] = useState(DEFAULT_CONTACT_DETAILS);

  useEffect(() => {
    if (!refreshTrigger) return;
    let cancelled = false;
    fetchLatestContactDetails().then((details) => {
      if (!cancelled) setContactDetails(details);
    });
    return () => {
      cancelled = true;
    };
  }, [refreshTrigger]);

  return contactDetails;
}
