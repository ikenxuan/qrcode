'use client';

import type { Dispatch, RefObject, SetStateAction } from 'react';
import {
  Button,
  Checkbox,
  CheckboxGroup,
  Description,
  FieldError,
  Form,
  Label,
  TextArea,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
} from '@heroui/react';
import {
  Boxes,
  CircleDashed,
  Focus,
  Grid3x3,
  ImagePlus,
  ListChecks,
  PaintBucket,
  QrCode,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';

import {
  cornerDotTypes,
  cornerSquareTypes,
  defaultPlaygroundState,
  dotTypes,
  dyDefaults,
  dyFallbackContent,
  dyFrameStyles,
  dyPresetOptions,
  fallbackContent,
  presetOptions,
  qrDefaults,
  shapeTypes,
} from './constants';
import { ColorPickerControl, FieldSection, NumberSetting, OptionSelect } from './shared-controls';
import { PresetPicker } from './preset-picker';
import { DyStyleControls } from './dy-style-controls';
import { findMatchingPreset } from './preset-picker-utils';
import { buildQRCodeOptions } from './options';
import type { CodeType, DyPresetKey, PlaygroundState, PresetKey } from './types';

const qrVisualPresets = presetOptions.map((preset) => ({
  ...preset,
  foreground: preset.style.dotColor,
  background: preset.style.backgroundColor,
  accent: preset.style.useDotGradient ? preset.style.dotGradientTo : preset.style.cornerSquareColor,
  qrOptions: buildQRCodeOptions({ ...defaultPlaygroundState, ...preset.style }, null),
}));

type FeatureKey =
  | 'dots-gradient'
  | 'corner-square-gradient'
  | 'corner-dot-gradient'
  | 'background-gradient'
  | 'transparent-background'
  | 'circle-shape';

function featureSelection(state: PlaygroundState): FeatureKey[] {
  const selected: FeatureKey[] = [];

  if (state.useDotGradient) selected.push('dots-gradient');
  if (state.useCornerSquareGradient) selected.push('corner-square-gradient');
  if (state.useCornerDotGradient) selected.push('corner-dot-gradient');
  if (state.useBackgroundGradient && !state.transparentBackground) selected.push('background-gradient');
  if (state.transparentBackground) selected.push('transparent-background');
  if (state.shape === 'circle') selected.push('circle-shape');

  return selected;
}

function UploadedImageRow({
  changeLabel,
  hasImage,
  imageName,
  previewUrl,
  removeLabel,
  selectLabel,
  onPick,
  onRemove,
}: {
  changeLabel: string;
  hasImage: boolean;
  imageName: string;
  previewUrl: string;
  removeLabel: string;
  selectLabel: string;
  onPick: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      {previewUrl ? (
        // eslint-disable-next-line next/no-img-element -- Preview is a browser-created object URL.
        <img
          alt="已选图片"
          className="size-12 shrink-0 rounded-md border border-border object-contain"
          src={previewUrl}
        />
      ) : null}
      <Button className="w-full sm:w-auto" variant="secondary" onPress={onPick}>
        <Upload aria-hidden />
        {hasImage ? changeLabel : selectLabel}
      </Button>
      {hasImage ? (
        <>
          <span className="min-w-0 max-w-full truncate font-mono text-xs text-muted sm:max-w-48">
            {imageName}
          </span>
          <Button className="w-full sm:w-auto" size="sm" variant="ghost" onPress={onRemove}>
            <Trash2 aria-hidden />
            {removeLabel}
          </Button>
        </>
      ) : null}
    </div>
  );
}

export function PlaygroundControls({
  state,
  setState,
  logoInputRef,
  centerImageInputRef,
  hasLogo,
  hasCenterImage,
  logoName,
  logoPreviewUrl,
  centerImageName,
  centerImagePreviewUrl,
  onPickLogo,
  onRemoveLogo,
  onPickCenterImage,
  onRemoveCenterImage,
}: {
  state: PlaygroundState;
  setState: Dispatch<SetStateAction<PlaygroundState>>;
  logoInputRef: RefObject<HTMLInputElement | null>;
  centerImageInputRef: RefObject<HTMLInputElement | null>;
  hasLogo: boolean;
  hasCenterImage: boolean;
  logoName: string;
  logoPreviewUrl: string;
  centerImageName: string;
  centerImagePreviewUrl: string;
  onPickLogo: (file: File | undefined) => void;
  onRemoveLogo: () => void;
  onPickCenterImage: (file: File | undefined) => void;
  onRemoveCenterImage: () => void;
}) {
  const selectedFrameStyle = dyFrameStyles.find((style) => style.value === state.dyFrameStyle);
  const frameHasEnds = ['arcs', 'ring', 'double', 'dashes', 'ticks', 'segments', 'spark', 'gear', 'radar', 'dotted-ring'].includes(state.dyFrameStyle);
  const frameUsesCount = !['arcs', 'ring', 'double'].includes(state.dyFrameStyle);
  const isDy = state.codeType === 'dy';
  const contentBytes = new TextEncoder().encode(state.content).length;
  const overDyLimit = isDy && contentBytes > 51;

  function patchState(patch: Partial<PlaygroundState>) {
    setState((current) => ({ ...current, ...patch }));
  }

  function updateCodeType(codeType: CodeType) {
    setState((current) => {
      if (current.codeType === codeType) return current;

      const nextFallback = codeType === 'qrcode' ? fallbackContent : dyFallbackContent;
      const content
        = current.content.trim() === ''
          || current.content === fallbackContent
          || current.content === dyFallbackContent
          ? nextFallback
          : current.content;

      return { ...current, codeType, content };
    });
  }

  function resetCurrentDefaults() {
    patchState(isDy ? dyDefaults : qrDefaults);
  }

  function applyDyPreset(nextPreset: DyPresetKey) {
    const preset = dyPresetOptions.find((item) => item.value === nextPreset);
    if (!preset) return;

    setState((current) => ({ ...current, ...preset.style }));
  }

  function applyPreset(nextPreset: PresetKey) {
    const preset = presetOptions.find((item) => item.value === nextPreset);
    if (!preset) return;

    setState((current) => ({ ...current, ...preset.style }));
  }

  function updateFeatures(selected: string[]) {
    const next = new Set(selected);
    const transparentBackground = next.has('transparent-background');

    patchState({
      useDotGradient: next.has('dots-gradient'),
      useCornerSquareGradient: next.has('corner-square-gradient'),
      useCornerDotGradient: next.has('corner-dot-gradient'),
      useBackgroundGradient: next.has('background-gradient') && !transparentBackground,
      transparentBackground,
      shape: next.has('circle-shape') ? 'circle' : 'square',
    });
  }

  return (
    <Form className="grid min-w-0 gap-6 sm:gap-8" onSubmit={(event) => event.preventDefault()}>
      <input
        ref={logoInputRef}
        className="hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          onPickLogo(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
      <input
        ref={centerImageInputRef}
        className="hidden"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          onPickCenterImage(event.currentTarget.files?.[0]);
          event.currentTarget.value = '';
        }}
      />

      <section className="grid min-w-0 gap-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2.5 text-sm font-semibold"><span className="font-mono text-xs text-rust">01</span>填写内容</h2>
          <span className="text-xs text-muted">链接或文本，均可生成</span>
        </div>
        <ToggleButtonGroup
          aria-label="二维码类型"
          fullWidth
          isDetached
          className="w-full rounded-xl bg-surface-secondary p-1"
          selectedKeys={new Set([state.codeType])}
          selectionMode="single"
          onSelectionChange={(keys) => {
            const selected = [...keys][0];
            if (selected) updateCodeType(selected as CodeType);
          }}
        >
          {([
            ['qrcode', '标准二维码', QrCode],
            ['dy', '抖音码', CircleDashed],
          ] as const).map(([value, label, Icon]) => (
            <ToggleButton
              key={value}
              className="min-h-11 min-w-0 flex-1 justify-center gap-2 px-2 text-xs data-[selected=true]:bg-surface data-[selected=true]:font-semibold data-[selected=true]:text-foreground data-[selected=true]:shadow-sm sm:text-sm"
              id={value}
              variant="ghost"
            >
              <Icon aria-hidden="true" size={16} />{label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <TextField className="grid min-w-0 gap-1.5" fullWidth isInvalid={overDyLimit} name="content" value={state.content} onChange={(content) => patchState({ content })}>
          <Label className="text-sm font-medium">{isDy ? '抖音码内容' : '二维码内容'}</Label>
          <TextArea aria-describedby="content-hint" className="min-h-24 resize-y text-base leading-7 sm:min-h-28 sm:text-sm" placeholder="输入链接或想分享的文字…" rows={3} spellCheck={false} />
          <Description className="mt-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-1 text-xs leading-5" id="content-hint">
            <span>{isDy ? '最多 51 字节，约 17 个汉字' : '内容仅在本机处理'}</span>
            <span className="font-mono tabular-nums">{isDy ? `${contentBytes} / 51 字节` : `${state.content.length.toLocaleString()} 字符`}</span>
          </Description>
          {overDyLimit ? <FieldError className="text-xs">内容超出抖音码的 51 字节上限，请缩短后重试。</FieldError> : null}
        </TextField>
      </section>

      <section className="grid min-w-0 gap-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2.5 text-sm font-semibold"><span className="font-mono text-xs text-rust">02</span>选择风格</h2>
          <Button className="min-h-10 text-muted" size="sm" variant="ghost" onPress={resetCurrentDefaults}>
            <RotateCcw aria-hidden size={13} />重置外观
          </Button>
        </div>
        {isDy ? (
          <PresetPicker
            key="douyin"
            circular
            options={dyPresetOptions.map((preset) => ({ ...preset, foreground: preset.style.dyDarkColor, background: preset.style.dyLightColor, accent: preset.style.dyDarkColor }))}
            value={findMatchingPreset(dyPresetOptions, state)?.value}
            onChange={applyDyPreset}
          />
        ) : (
          <PresetPicker
            key="qrcode"
            options={qrVisualPresets}
            value={findMatchingPreset(presetOptions, state)?.value}
            onChange={applyPreset}
          />
        )}
      </section>

      <section className="grid min-w-0 gap-2 border-t border-separator pt-5" aria-label="自定义细节">
        <div className="flex min-h-10 items-center gap-2 text-muted">
          <Sparkles aria-hidden size={15} />
          <h2 className="text-sm font-medium text-foreground">自定义细节</h2>
          <span className="ml-auto text-xs">按需展开</span>
        </div>
      {isDy ? (
        <>
          <FieldSection
            description="设置画布、基础配色和中心图片；码点、定位点与外圈可以在下方分别定制。"
            icon={<Grid3x3 aria-hidden className="size-4" />}
            title="画布与中心图片"
          >
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <NumberSetting
                label="尺寸"
                maxValue={720}
                minValue={240}
                step={8}
                value={state.dySize}
                onChange={(dySize) => patchState({ dySize })}
              />
              <NumberSetting
                label="外边距"
                maxValue={48}
                minValue={0}
                step={2}
                value={state.dyMargin}
                onChange={(dyMargin) => patchState({ dyMargin })}
              />
              <ColorPickerControl
                label="前景色"
                value={state.dyDarkColor}
                onChange={(dyDarkColor) => patchState({ dyDarkColor })}
              />
              <ColorPickerControl
                isDisabled={state.dyTransparent}
                label="背景色"
                value={state.dyLightColor}
                onChange={(dyLightColor) => patchState({ dyLightColor })}
              />
            </div>

            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <Checkbox
                isSelected={state.dyTransparent}
                onChange={(dyTransparent) => patchState({ dyTransparent })}
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  透明背景
                </Checkbox.Content>
                <Description>PNG / WebP / SVG 保留 alpha</Description>
              </Checkbox>
              <Checkbox
                isDisabled={hasCenterImage}
                isSelected={state.dyLogo}
                onChange={(dyLogo) => patchState({ dyLogo })}
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  中心播放图标
                </Checkbox.Content>
                <Description>
                  {hasCenterImage ? '已由中心图片替代' : '抖音官方中心图形'}
                </Description>
              </Checkbox>
            </div>

            <div className="grid min-w-0 gap-2">
              <Label className="text-sm font-medium">中心图片</Label>
              <Description>
                上传后覆盖整个中心圆盘并替换播放图标，图片会按 cover 方式裁剪成圆形。
              </Description>
              <UploadedImageRow
                changeLabel="更换中心图片"
                hasImage={hasCenterImage}
                imageName={centerImageName}
                previewUrl={centerImagePreviewUrl}
                removeLabel="移除"
                selectLabel="选择中心图片"
                onPick={() => centerImageInputRef.current?.click()}
                onRemove={onRemoveCenterImage}
              />
            </div>
          </FieldSection>

          <DyStyleControls state={state} onChange={patchState} />

          <FieldSection
            description="数据全部在内圈，外圈可以自由换样式；分段式外圈会自动避开三个定位环和右上角图片。"
            icon={<CircleDashed aria-hidden className="size-4" />}
            title="外圈装饰"
          >
            <Checkbox isSelected={state.dyFrame} onChange={(dyFrame) => patchState({ dyFrame })}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                显示外圈
              </Checkbox.Content>
              <Description>
                {selectedFrameStyle?.description ?? '选择样式后实时生效'}
              </Description>
            </Checkbox>

            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <OptionSelect
                isDisabled={!state.dyFrame}
                label="外圈样式"
                options={dyFrameStyles}
                value={state.dyFrameStyle}
                onChange={(dyFrameStyle) => patchState({ dyFrameStyle })}
              />
              <NumberSetting
                describe={(value) => `${value}（设计单位）`}
                isDisabled={!state.dyFrame}
                label="外圈粗细"
                maxValue={16}
                minValue={1}
                step={0.5}
                value={state.dyFrameWidth}
                onChange={(dyFrameWidth) =>
                  patchState({
                    dyFrameWidth,
                    ...(state.dyFrameRadius > dyFrameWidth / 2
                      ? { dyFrameRadius: dyFrameWidth / 2 }
                      : {}),
                  })
                }
              />
              <NumberSetting
                describe={(value) => `${value.toFixed(1)}（设计单位）`}
                isDisabled={!state.dyFrame || !frameHasEnds}
                label="外圈圆角"
                maxValue={state.dyFrameWidth / 2}
                minValue={0}
                step={0.1}
                value={state.dyFrameRadius}
                onChange={(dyFrameRadius) => patchState({ dyFrameRadius })}
              />
              {state.dyFrameStyle === 'arcs' ? (
                <NumberSetting
                  describe={(value) => `${value}°`}
                  isDisabled={!state.dyFrame}
                  label="弧段角度"
                  maxValue={120}
                  minValue={4}
                  step={2}
                  value={state.dyFrameSpan}
                  onChange={(dyFrameSpan) => patchState({ dyFrameSpan })}
                />
              ) : null}
              {frameUsesCount ? (
                <NumberSetting
                  describe={(value) => `${value} 个`}
                  isDisabled={!state.dyFrame}
                  label="分段数量"
                  maxValue={120}
                  minValue={4}
                  step={1}
                  value={state.dyFrameCount}
                  onChange={(dyFrameCount) => patchState({ dyFrameCount })}
                />
              ) : null}
              <NumberSetting
                label="外圈旋转"
                describe={(value) => `${value}°`}
                isDisabled={!state.dyFrame || ['ring', 'double'].includes(state.dyFrameStyle)}
                minValue={0} maxValue={360} step={1} value={state.dyFrameRotation}
                onChange={(dyFrameRotation) => patchState({ dyFrameRotation })}
              />
              <NumberSetting
                label="定位点避让间距"
                describe={(value) => `额外留白 ${value.toFixed(1)}°`}
                isDisabled={!state.dyFrame}
                minValue={0} maxValue={5} step={0.5} value={state.dyFrameGap}
                onChange={(dyFrameGap) => patchState({ dyFrameGap })}
              />
            </div>
          </FieldSection>

          <FieldSection
            description="图片会居中裁剪成圆形，放在右上角固定槽位；该槽位不占用有效数据位。"
            icon={<ImagePlus aria-hidden className="size-4" />}
            title="右上角图片"
          >
            <Checkbox isSelected={state.dyBadge} onChange={(dyBadge) => patchState({ dyBadge })}>
              <Checkbox.Content>
                <Checkbox.Control>
                  <Checkbox.Indicator />
                </Checkbox.Control>
                显示右上角图片
              </Checkbox.Content>
              <Description>对应官方码的 315° 圆形槽位</Description>
            </Checkbox>

            <UploadedImageRow
              changeLabel="更换图片"
              hasImage={hasLogo}
              imageName={logoName}
              previewUrl={logoPreviewUrl}
              removeLabel="移除"
              selectLabel="选择图片"
              onPick={() => logoInputRef.current?.click()}
              onRemove={onRemoveLogo}
            />

            {state.dyBadge ? (
              <NumberSetting
                describe={(value) => `半径 ${value}（设计单位）`}
                label="图片大小"
                maxValue={26}
                minValue={12}
                step={1}
                value={state.dyBadgeRadius}
                onChange={(dyBadgeRadius) => patchState({ dyBadgeRadius })}
              />
            ) : null}
          </FieldSection>
        </>
      ) : (
        <>
          <FieldSection
            description="控制外轮廓、点阵风格、画布尺寸和留白。"
            icon={<Boxes aria-hidden className="size-4" />}
            title="外观与尺寸"
          >
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <OptionSelect
                label="整体形状"
                options={shapeTypes}
                value={state.shape}
                onChange={(shape) => patchState({ shape })}
              />
              <OptionSelect
                label="点阵样式"
                options={dotTypes}
                value={state.dotType}
                onChange={(dotType) => patchState({ dotType })}
              />
              <NumberSetting
                label="尺寸"
                maxValue={640}
                minValue={180}
                step={20}
                value={state.size}
                onChange={(size) => patchState({ size })}
              />
              <NumberSetting
                label="外边距"
                maxValue={40}
                minValue={0}
                step={2}
                value={state.margin}
                onChange={(margin) => patchState({ margin })}
              />
              <NumberSetting
                describe={(value) => `圆角 ${Math.round(value * 100)}%`}
                label="背景圆角"
                maxValue={0.5}
                minValue={0}
                step={0.02}
                value={state.backgroundRound}
                onChange={(backgroundRound) => patchState({ backgroundRound })}
              />
            </div>
          </FieldSection>

          <FieldSection
            description="可多选。透明背景开启后会忽略背景色、背景渐变和背景圆角。"
            icon={<ListChecks aria-hidden className="size-4" />}
            title="生成特性"
          >
            <CheckboxGroup name="render-options" value={featureSelection(state)} onChange={updateFeatures}>
              <Label className="sr-only">生成特性</Label>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <Checkbox value="dots-gradient">
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    点阵渐变
                  </Checkbox.Content>
                  <Description>让点阵呈现双色过渡</Description>
                </Checkbox>
                <Checkbox value="corner-square-gradient">
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    外框渐变
                  </Checkbox.Content>
                  <Description>为定位角外框添加渐变</Description>
                </Checkbox>
                <Checkbox value="corner-dot-gradient">
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    内点渐变
                  </Checkbox.Content>
                  <Description>为定位角中心添加渐变</Description>
                </Checkbox>
                <Checkbox isDisabled={state.transparentBackground} value="background-gradient">
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    背景渐变
                  </Checkbox.Content>
                  <Description>为画布添加双色渐变</Description>
                </Checkbox>
                <Checkbox value="transparent-background">
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    透明背景
                  </Checkbox.Content>
                  <Description>适合叠放在海报或底图上</Description>
                </Checkbox>
                <Checkbox value="circle-shape">
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    圆形轮廓
                  </Checkbox.Content>
                  <Description>将外轮廓裁切为圆形</Description>
                </Checkbox>
              </div>
            </CheckboxGroup>
          </FieldSection>

          <FieldSection
            description="18 种点阵可以与定位角自由组合。调整密度留出细缝，旋转改变纹样方向。"
            icon={<Grid3x3 aria-hidden className="size-4" />}
            title="点阵"
          >
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <NumberSetting
                label="点阵密度"
                minValue={0.65} maxValue={1} step={0.01}
                describe={(value) => `填充 ${Math.round(value * 100)}%`}
                value={state.dotScale} onChange={(dotScale) => patchState({ dotScale })}
              />
              <NumberSetting
                label="纹样旋转"
                minValue={0} maxValue={360} step={5}
                describe={(value) => `${value}°`}
                value={state.dotRotation} onChange={(dotRotation) => patchState({ dotRotation })}
              />
              <NumberSetting
                label="纹样圆润度"
                minValue={0} maxValue={1} step={0.05}
                isDisabled={!['mosaic', 'stripe', 'woven', 'circuit', 'petal', 'cross', 'beads', 'star', 'leaf', 'sparkle'].includes(state.dotType)}
                describe={(value) => `${Math.round(value * 100)}%`}
                value={state.dotRoundness} onChange={(dotRoundness) => patchState({ dotRoundness })}
              />
              <ColorPickerControl label="点阵色" value={state.dotColor} onChange={(dotColor) => patchState({ dotColor })} />
              <ColorPickerControl
                isDisabled={!state.useDotGradient}
                label="点阵渐变末端"
                value={state.dotGradientTo}
                onChange={(dotGradientTo) => patchState({ dotGradientTo })}
              />
            </div>
          </FieldSection>

          <FieldSection
            description="分别控制三个定位角的外框和中心点。"
            icon={<Focus aria-hidden className="size-4" />}
            title="定位角"
          >
            <div className="grid min-w-0 gap-4">
              <OptionSelect
                label="外框样式"
                options={cornerSquareTypes}
                value={state.cornerSquareType}
                onChange={(cornerSquareType) => patchState({ cornerSquareType })}
              />
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <ColorPickerControl
                  label="外框颜色"
                  value={state.cornerSquareColor}
                  onChange={(cornerSquareColor) => patchState({ cornerSquareColor })}
                />
                <ColorPickerControl
                  isDisabled={!state.useCornerSquareGradient}
                  label="外框渐变末端"
                  value={state.cornerSquareGradientTo}
                  onChange={(cornerSquareGradientTo) => patchState({ cornerSquareGradientTo })}
                />
              </div>
              <OptionSelect
                label="内点样式"
                options={cornerDotTypes}
                value={state.cornerDotType}
                onChange={(cornerDotType) => patchState({ cornerDotType })}
              />
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <ColorPickerControl
                  label="内点颜色"
                  value={state.cornerDotColor}
                  onChange={(cornerDotColor) => patchState({ cornerDotColor })}
                />
                <ColorPickerControl
                  isDisabled={!state.useCornerDotGradient}
                  label="内点渐变末端"
                  value={state.cornerDotGradientTo}
                  onChange={(cornerDotGradientTo) => patchState({ cornerDotGradientTo })}
                />
              </div>
            </div>
          </FieldSection>

          <FieldSection
            description="支持纯色、渐变、透明和圆角比例。"
            icon={<PaintBucket aria-hidden className="size-4" />}
            title="背景"
          >
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <ColorPickerControl
                isDisabled={state.transparentBackground}
                label="背景色"
                value={state.backgroundColor}
                onChange={(backgroundColor) => patchState({ backgroundColor })}
              />
              <ColorPickerControl
                isDisabled={state.transparentBackground || !state.useBackgroundGradient}
                label="背景渐变末端"
                value={state.backgroundGradientTo}
                onChange={(backgroundGradientTo) => patchState({ backgroundGradientTo })}
              />
            </div>
          </FieldSection>

          <FieldSection
            description="添加品牌图片，自由调整占比、留白与圆角。"
            icon={<ImagePlus aria-hidden className="size-4" />}
            title="中心 Logo"
          >
            <UploadedImageRow
              changeLabel="更换 Logo"
              hasImage={hasLogo}
              imageName={logoName}
              previewUrl={logoPreviewUrl}
              removeLabel="移除"
              selectLabel="选择 Logo"
              onPick={() => logoInputRef.current?.click()}
              onRemove={onRemoveLogo}
            />

            {hasLogo ? (
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <NumberSetting
                  describe={(value) => `占比 ${Math.round(value * 100)}%`}
                  label="Logo 占比"
                  maxValue={0.4}
                  minValue={0.05}
                  step={0.01}
                  value={state.imageSize}
                  onChange={(imageSize) => patchState({ imageSize })}
                />
                <NumberSetting
                  label="Logo 留白"
                  maxValue={24}
                  minValue={0}
                  step={1}
                  value={state.logoMargin}
                  onChange={(logoMargin) => patchState({ logoMargin })}
                />
                <NumberSetting
                  describe={(value) => `圆角 ${Math.round(value * 100)}%`}
                  label="Logo 圆角"
                  maxValue={0.5}
                  minValue={0}
                  step={0.02}
                  value={state.logoRound}
                  onChange={(logoRound) => patchState({ logoRound })}
                />
                <Checkbox
                  isSelected={state.hideBackgroundDots}
                  onChange={(hideBackgroundDots) => patchState({ hideBackgroundDots })}
                >
                  <Checkbox.Content>
                    <Checkbox.Control>
                      <Checkbox.Indicator />
                    </Checkbox.Control>
                    挖空 Logo 下方点阵
                  </Checkbox.Content>
                  <Description>保持 Logo 区域清晰</Description>
                </Checkbox>
              </div>
            ) : null}
          </FieldSection>
        </>
      )}
      </section>
    </Form>
  );
}
