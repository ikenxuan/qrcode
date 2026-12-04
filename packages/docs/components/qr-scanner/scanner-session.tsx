'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ScanDetails } from '../qrcode-playground/types';

export interface ScanCapture {
  image: string;
  width: number;
  height: number;
  results: ScanDetails[];
  elapsedMs: number;
  source: 'camera' | 'image';
}

interface ScanSelection {
  detail: ScanDetails;
  elapsedMs: number;
  source: ScanCapture['source'];
}

const storageKey = 'qrcode.scan-selection.v1';
const ScannerContext = createContext<{
  capture: ScanCapture | null;
  setCapture: (capture: ScanCapture | null) => void;
  selection: ScanSelection | null;
  isRestoring: boolean;
  selectResult: (capture: ScanCapture, index: number) => void;
} | null>(null);

export function ScannerSessionProvider({ children }: { children: ReactNode }) {
  const [capture, setCapture] = useState<ScanCapture | null>(null);
  const [selection, setSelection] = useState<ScanSelection | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect(() => {
    // The document's stable scrollbar gutter otherwise leaves a strip beside a fixed camera.
    const root = document.documentElement;
    const body = document.body;
    const added = [
      { element: root, name: '[scrollbar-gutter:auto]!' },
      { element: root, name: 'overflow-hidden' },
      { element: root, name: 'overscroll-none' },
      { element: body, name: 'overflow-hidden' },
    ].filter(({ element, name }) => !element.classList.contains(name));
    added.forEach(({ element, name }) => element.classList.add(name));
    return () => added.forEach(({ element, name }) => element.classList.remove(name));
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const stored: ScanSelection | null = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
        if (stored && typeof stored.detail?.text === 'string'
          && Array.isArray(stored.detail.points)
          && Number.isFinite(stored.detail.width) && stored.detail.width > 0
          && Number.isFinite(stored.detail.height) && stored.detail.height > 0
          && Number.isFinite(stored.elapsedMs) && stored.elapsedMs >= 0
          && (stored.source === 'camera' || stored.source === 'image')) {
          setSelection(stored);
        }
      }
      catch {
        // In-memory navigation remains available when tab storage is disabled.
      }
      setIsRestoring(false);
    });
  }, []);

  const selectResult = useCallback((frame: ScanCapture, index: number) => {
    const detail = frame.results[index];
    if (!detail) return;
    const next = { detail, elapsedMs: frame.elapsedMs, source: frame.source };
    setCapture(frame);
    setSelection(next);
    try {
      // Store text details only; camera pictures stay in memory for this scanner session.
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    }
    catch {
      // Storage limits must not interrupt scanning or result navigation.
    }
  }, []);

  return (
    <ScannerContext value={{ capture, setCapture, selection, isRestoring, selectResult }}>
      {children}
    </ScannerContext>
  );
}

export function useScannerSession() {
  const session = useContext(ScannerContext);
  if (!session) throw new Error('ScannerSessionProvider is required');
  return session;
}
