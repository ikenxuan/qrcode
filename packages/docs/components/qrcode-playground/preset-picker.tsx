'use client';

import { useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Button, Description, Disclosure, Radio, RadioGroup, useIsomorphicLayoutEffect } from '@heroui/react';
import { ChevronDown } from 'lucide-react';
import { getInitialSlotValue, getPresetSections, getSlotValueOnCollapse } from './preset-picker-utils';

export interface VisualPreset<T extends string> {
  value: T;
  label: string;
  description?: string;
  foreground: string;
  background: string;
  accent: string;
}

export function PresetPicker<T extends string>({
  options,
  value,
  circular,
  onChange,
}: {
  options: VisualPreset<T>[];
  value: T | undefined;
  circular?: boolean;
  onChange: (value: T) => void;
}) {
  const [isMoreExpanded, setIsMoreExpanded] = useState(false);
  const [replaceablePresetValue, setReplaceablePresetValue] = useState<T | undefined>(() => getInitialSlotValue(options, value));
  const presetGridRef = useRef<HTMLDivElement>(null);
  const previousReplaceablePresetRef = useRef(replaceablePresetValue);
  const { featured, overflow } = getPresetSections(options, replaceablePresetValue);

  useIsomorphicLayoutEffect(() => {
    if (previousReplaceablePresetRef.current === replaceablePresetValue) return;
    previousReplaceablePresetRef.current = replaceablePresetValue;

    const slot = presetGridRef.current?.querySelector<HTMLElement>('[data-preset-slot="true"]');
    if (!slot) return;

    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        slot,
        { autoAlpha: 0.48, filter: 'blur(6px)', y: 5, scale: 0.985 },
        {
          autoAlpha: 1,
          filter: 'blur(0px)',
          y: 0,
          scale: 1,
          duration: 0.24,
          ease: 'power2.out',
          overwrite: 'auto',
          clearProps: 'opacity,visibility,filter,transform',
        },
      );
    });
    media.add('(prefers-reduced-motion: reduce)', () => {
      gsap.fromTo(
        slot,
        { autoAlpha: 0.82 },
        { autoAlpha: 1, duration: 0.12, ease: 'power2.out', overwrite: 'auto', clearProps: 'opacity,visibility' },
      );
    });

    return () => media.revert();
  }, [replaceablePresetValue]);

  function handleExpandedChange(isExpanded: boolean) {
    if (!isExpanded) {
      const nextSlotValue = getSlotValueOnCollapse(value, overflow);
      if (nextSlotValue !== undefined) setReplaceablePresetValue(nextSlotValue);
    }
    setIsMoreExpanded(isExpanded);
  }

  const renderPreset = (option: VisualPreset<T>, isReplaceableSlot = false) => (
    <Radio
      key={option.value}
      className="min-w-0"
      value={option.value}
    >
      <Radio.Content
        aria-label={option.label}
        data-preset-slot={isReplaceableSlot ? 'true' : undefined}
        className={`group relative flex min-h-24 w-full min-w-0 flex-col items-stretch gap-1 rounded-xl border p-1.5 text-left transition-[border-color,box-shadow,background-color] duration-200 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:min-h-25 sm:gap-1.5 sm:p-2 ${value === option.value ? 'border-rust bg-rust-soft/20 ring-1 ring-rust/35' : 'border-border bg-surface hover:border-rust/50 hover:bg-surface-secondary/70'}`}
      >
        <Radio.Control className="absolute right-2 top-2 z-10 size-4 rounded-full border border-border bg-surface">
          <Radio.Indicator>
            {({ isSelected }) => isSelected ? <span className="size-2 rounded-full bg-rust" /> : null}
          </Radio.Indicator>
        </Radio.Control>
        <svg
          aria-hidden="true"
          className="block max-h-14 aspect-[112/58] w-full overflow-hidden rounded-lg sm:max-h-none"
          viewBox="0 0 112 58"
        >
          <rect fill={option.background} height="58" rx={8} width="112" />
          {circular ? (
            <>
              <circle cx="56" cy="29" fill={option.foreground} r="17" />
              <circle cx="56" cy="29" fill={option.background} r="8" />
            </>
          ) : (
            <path
              d="M12 10h15v15H12zm4 4v7h7v-7zm65-4h15v15H81zm4 4v7h7v-7zM12 33h15v15H12zm4 4v7h7v-7zm20-27h8v8h-8zm12 0h8v8h-8zm-12 12h8v8h-8zm12 0h8v8h-8zm12-12h8v8h-8zm0 12h8v8h-8zm-24 12h8v8h-8zm12 0h8v8h-8zm12 0h8v8h-8zm12 0h8v8h-8zm-24 12h8v8h-8zm24-12h8v8h-8zm12 12h8v8h-8z"
              fill={option.foreground}
            />
          )}
          <circle cx="99" cy="45" fill={option.accent} r="5" />
        </svg>
        <span className="min-w-0 truncate px-1 text-center text-[11px] font-medium text-foreground sm:text-xs">{option.label}</span>
      </Radio.Content>
      {option.description ? <Description className="sr-only">{option.description}</Description> : null}
    </Radio>
  );

  return (
    <RadioGroup
      aria-label="风格预设"
      className="grid gap-3"
      name={circular ? 'douyin-style-preset' : 'qr-style-preset'}
      value={value ?? ''}
      onChange={(nextValue) => onChange(nextValue as T)}
    >
      <div ref={presetGridRef} className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {featured.map((option, index) => renderPreset(option, index === 3))}
      </div>
      {overflow.length > 0 ? (
        <Disclosure
          className="grid gap-3"
          isExpanded={isMoreExpanded}
          onExpandedChange={handleExpandedChange}
        >
          <Disclosure.Heading>
            <Button
              className="min-h-11 w-full justify-center gap-2 text-muted"
              slot="trigger"
              variant="ghost"
            >
              {isMoreExpanded ? '收起其他风格' : `全部 ${options.length} 款风格`}
              <Disclosure.Indicator><ChevronDown aria-hidden="true" className="size-4" /></Disclosure.Indicator>
            </Button>
          </Disclosure.Heading>
          <Disclosure.Content>
            <Disclosure.Body className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4 sm:gap-3">
              {overflow.map((option) => renderPreset(option))}
            </Disclosure.Body>
          </Disclosure.Content>
        </Disclosure>
      ) : null}
      <p className="text-xs leading-5 text-muted">
        {value ? '选好风格后，还可以展开下方选项微调。' : '已自定义样式 · 选择预设可重新应用整套外观。'}
      </p>
    </RadioGroup>
  );
}
