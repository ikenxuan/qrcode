'use client';

import type { Key } from 'react';
import { Accordion, Button, Card, Chip, ScrollShadow, Tabs } from '@heroui/react';
import { CheckCircle2, ChevronDown, Code2, Copy } from 'lucide-react';
import { encodings } from './constants';
import { OptionSelect } from './shared-controls';
import type { CodeSample, CodeSampleKey, Encoding, OutputFormat } from './types';
import { highlightCode } from './utils';

export function CodeSamplePanel({
  samples,
  selectedKey,
  copiedKey,
  encoding,
  format,
  onEncodingChange,
  onSelect,
  onCopy,
}: {
  samples: CodeSample[];
  selectedKey: CodeSampleKey;
  copiedKey: CodeSampleKey | '';
  encoding: Encoding;
  format: OutputFormat;
  onEncodingChange: (encoding: Encoding) => void;
  onSelect: (key: CodeSampleKey) => void;
  onCopy: (sample: CodeSample) => void;
}) {
  const selectedSample = samples.find((sample) => sample.key === selectedKey) ?? samples[0];

  return (
    <Accordion className="mt-5 w-full rounded-2xl border border-border/70 bg-surface shadow-sm" hideSeparator>
      <Accordion.Item>
        <Accordion.Heading>
          <Accordion.Trigger className="min-h-16 gap-3 px-4 py-4 text-left sm:px-6">
            <Code2 aria-hidden className="size-4 shrink-0 text-muted" />
            <span className="grid min-w-0 gap-1">
              <span className="text-sm font-semibold text-foreground">在你的项目中使用</span>
              <span className="truncate text-xs font-normal text-muted">Node.js / React / Vue / Browser</span>
            </span>
            <Accordion.Indicator><ChevronDown aria-hidden className="size-4 text-muted" /></Accordion.Indicator>
          </Accordion.Trigger>
        </Accordion.Heading>
        <Accordion.Panel>
          <Accordion.Body className="grid min-w-0 gap-4 px-4 pb-5 pt-0 sm:px-6">
            <div className="flex flex-col gap-4 border-b border-separator pb-4 sm:flex-row sm:items-end sm:justify-between">
              <p className="max-w-xl text-xs leading-5 text-muted">示例代码会跟随当前配置同步更新，复制后即可开始集成。</p>
              <div className="w-full sm:max-w-56">
                <OptionSelect isDisabled={format === 'svg'} label="返回数据格式" options={encodings} value={encoding} onChange={onEncodingChange} />
              </div>
            </div>

            <Card className="min-w-0 border border-border/70 bg-surface-secondary/55 shadow-none">
              <Card.Header className="flex-col items-start gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                <div className="grid min-w-0 gap-1">
                  <Card.Title className="text-base">多端调用示例</Card.Title>
                  <Card.Description>选择技术栈，获取当前样式对应的代码。</Card.Description>
                </div>
                <Button className="min-h-11 w-full sm:w-auto" onPress={() => onCopy(selectedSample)}>
                  {copiedKey === selectedSample.key ? <CheckCircle2 aria-hidden /> : <Copy aria-hidden />}
                  {copiedKey === selectedSample.key ? '已复制' : '复制当前示例'}
                </Button>
              </Card.Header>

              <Card.Content className="min-w-0 px-0 pb-0">
                <Tabs className="min-w-0 px-4 pb-4 sm:px-5" selectedKey={selectedKey} onSelectionChange={(key: Key) => onSelect(String(key) as CodeSampleKey)}>
                  <ScrollShadow className="max-w-full" hideScrollBar orientation="horizontal">
                    <Tabs.ListContainer className="w-fit max-w-full">
                      <Tabs.List aria-label="代码示例类型" className="w-fit *:whitespace-nowrap">
                        {samples.map((sample) => (
                          <Tabs.Tab key={sample.key} id={sample.key}>
                            {sample.label}<Tabs.Indicator />
                          </Tabs.Tab>
                        ))}
                      </Tabs.List>
                    </Tabs.ListContainer>
                  </ScrollShadow>

                  {samples.map((sample) => (
                    <Tabs.Panel key={sample.key} className="min-w-0 pt-4" id={sample.key}>
                      <div className="mb-3 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="min-w-0 text-sm leading-6 text-muted">{sample.description}</p>
                        <Chip size="sm" variant="tertiary" className="w-fit shrink-0 font-mono text-xs">{sample.language}</Chip>
                      </div>
                      <ScrollShadow className="max-h-[31rem] min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-background" orientation="vertical">
                        <pre className="m-0 min-w-max p-4 text-xs leading-7 sm:p-5 sm:text-sm">
                          <code className="font-mono text-foreground">
                            {highlightCode(sample.code).map((token, index) => (
                              <span key={`${token.value}-${index}`} className={token.className}>
                                {token.value}
                              </span>
                            ))}
                          </code>
                        </pre>
                      </ScrollShadow>
                    </Tabs.Panel>
                  ))}
                </Tabs>
              </Card.Content>
            </Card>
          </Accordion.Body>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
