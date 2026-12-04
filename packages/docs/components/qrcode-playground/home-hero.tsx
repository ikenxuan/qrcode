'use client';

import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Button, Chip, Link, ListBox, Select, Tooltip, toast } from '@heroui/react';
import { ArrowUpRight, Check, Copy, Terminal } from 'lucide-react';
import { docsRoute, withBasePath } from '@/lib/shared';
import { installCommands } from './constants';

export function HomeHero() {
  const heroRef = useRef<HTMLElement>(null);
  const [manager, setManager] = useState('pnpm');
  const [copiedManager, setCopiedManager] = useState('');
  const command = installCommands.find((item) => item.value === manager) ?? installCommands[0];

  useEffect(() => {
    const root = heroRef.current;
    if (!root) return;

    const media = gsap.matchMedia(root);
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        root.querySelectorAll('[data-hero-enter]'),
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.46, stagger: 0.07, ease: 'power2.out', clearProps: 'opacity,visibility,transform' },
      );
    });

    return () => media.revert();
  }, []);

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command.command);
      setCopiedManager(manager);
      toast.success(`${manager} 安装命令已复制`);
    }
    catch {
      setCopiedManager('');
      toast.danger('复制安装命令失败');
    }
  }

  return (
    <header
      ref={heroRef}
      className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 pb-4 pt-5 sm:gap-6 sm:px-6 sm:pb-9 sm:pt-12 lg:flex-row lg:items-end lg:justify-between lg:gap-8 lg:pt-16"
    >
      <div className="grid gap-2 sm:gap-3" data-hero-enter>
        <Chip color="accent" size="sm" variant="soft" className="w-fit font-mono text-[10px] tracking-[0.14em]">
          <span aria-hidden="true" className="mr-1.5 size-1.5 rounded-full bg-accent" />
          @ikenxuan/qrcode
        </Chip>
        <h1 className="max-w-2xl text-[clamp(1.625rem,7.6vw,2.25rem)] font-semibold leading-tight tracking-[-0.035em] sm:text-4xl xl:text-[2.65rem]">
          二维码生成与识别
        </h1>
        <p className="max-w-xl text-[13px] leading-5 text-muted sm:text-sm sm:leading-7">
          基于 Rust 与 WebAssembly，支持标准二维码与抖音码的生成、识别、样式定制及 PNG、JPEG、WebP、SVG 导出，可用于浏览器和 Node.js。
        </p>
      </div>

      <div className="grid min-w-0 gap-2 sm:gap-4 lg:w-[min(100%,32rem)] lg:justify-items-end" data-hero-enter>
        <nav aria-label="项目资源" className="hidden flex-wrap items-center gap-x-5 gap-y-2 text-sm sm:flex">
          <Chip size="sm" variant="tertiary" className="font-mono text-xs">Rust + WebAssembly</Chip>
          <Link className="gap-1" href={withBasePath(docsRoute)}>
            开发文档 <ArrowUpRight aria-hidden="true" size={14} />
          </Link>
          <Link className="gap-1" href="https://github.com/ikenxuan/qrcode" rel="noreferrer" target="_blank">
            GitHub <ArrowUpRight aria-hidden="true" size={14} />
          </Link>
        </nav>

        <div className="flex min-w-0 w-full items-center gap-1.5 rounded-xl border border-border bg-surface p-1.5 pl-2.5 shadow-sm sm:gap-2 sm:p-2 sm:pl-3 lg:max-w-[32rem]">
          <Terminal aria-hidden="true" className="size-4 shrink-0 text-muted" />
          <Select
            aria-label="包管理器"
            className="w-[4.75rem] shrink-0 sm:w-24"
            selectedKey={manager}
            onSelectionChange={(key) => {
              if (key !== null) setManager(String(key));
            }}
          >
            <Select.Trigger className="min-h-10 border-0 bg-transparent px-1.5 font-mono text-[11px] shadow-none sm:px-2 sm:text-xs">
              <Select.Value />
              <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
              <ListBox>
                {installCommands.map((item) => (
                  <ListBox.Item key={item.value} id={item.value} textValue={item.label}>
                    {item.label}<ListBox.ItemIndicator />
                  </ListBox.Item>
                ))}
              </ListBox>
            </Select.Popover>
          </Select>
          <code className="min-w-0 flex-1 whitespace-normal break-words font-mono text-[10px] leading-4 text-muted [overflow-wrap:anywhere] sm:whitespace-nowrap sm:text-[11px]">
            {command.command}
          </code>
          <Tooltip delay={400}>
            <Button
              isIconOnly
              aria-label={`复制 ${manager} 安装命令`}
              className="size-10 shrink-0"
              size="sm"
              variant="tertiary"
              onPress={() => void copyCommand()}
            >
              {copiedManager === manager ? <Check aria-hidden="true" size={15} /> : <Copy aria-hidden="true" size={15} />}
            </Button>
            <Tooltip.Content>复制安装命令</Tooltip.Content>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
