'use client';

import { Checkbox, Description } from '@heroui/react';
import { Focus, Grid3x3, PaintBucket } from 'lucide-react';
import { dyFinderDotStyles, dyFinderStyles, dyModuleStyles } from './constants';
import { ColorPickerControl, FieldSection, NumberSetting, OptionSelect } from './shared-controls';
import type { PlaygroundState } from './types';

const regionColors = [
  ['码点', 'dyUseModuleColor', 'dyModuleColor'],
  ['定位外框', 'dyUseFinderColor', 'dyFinderColor'],
  ['定位中心点', 'dyUseFinderDotColor', 'dyFinderDotColor'],
  ['外圈', 'dyUseFrameColor', 'dyFrameColor'],
  ['中心圆盘', 'dyUseCenterColor', 'dyCenterColor'],
  ['播放图标', 'dyUseLogoColor', 'dyLogoColor'],
] as const;

export function DyStyleControls({ state, onChange }: {
  state: PlaygroundState;
  onChange: (patch: Partial<PlaygroundState>) => void;
}) {
  return (
    <>
      <FieldSection
        title="码点样式"
        description="7 种码点独立调整粗细、间距；圆角弧条还可微调端点圆角。"
        icon={<Grid3x3 aria-hidden className="size-4" />}
      >
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <OptionSelect label="码点形状" options={dyModuleStyles} value={state.dyModuleStyle} onChange={(dyModuleStyle) => onChange({ dyModuleStyle })} />
          <NumberSetting label="弧条圆角" value={state.dyModuleRadius} minValue={0} maxValue={2.6} step={0.1}
            isDisabled={state.dyModuleStyle !== 'rounded'} describe={(value) => state.dyModuleStyle === 'rounded' ? `${value.toFixed(1)}（设计单位）` : '选择圆角弧条后可调'} onChange={(dyModuleRadius) => onChange({ dyModuleRadius })} />
          <NumberSetting label="码点粗细" value={state.dyModuleScale} minValue={0.85} maxValue={1.15} step={0.05}
            describe={(value) => `${Math.round(value * 100)}% · 沿半径方向缩放`} onChange={(dyModuleScale) => onChange({ dyModuleScale })} />
          <NumberSetting label="码点间距" value={state.dyModuleGap} minValue={0} maxValue={0.45} step={0.01}
            describe={(value) => `${value.toFixed(2)}° · 两端角向留白`} onChange={(dyModuleGap) => onChange({ dyModuleGap })} />
        </div>
      </FieldSection>

      <FieldSection
        title="定位点样式"
        description="外框与中心点分别选择形状。三个定位点保持固定位置，图片覆盖圆心后仍可用于识别。"
        icon={<Focus aria-hidden className="size-4" />}
      >
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <OptionSelect label="定位外框" options={dyFinderStyles} value={state.dyFinderStyle} onChange={(dyFinderStyle) => onChange({ dyFinderStyle })} />
          <OptionSelect label="定位中心点" options={dyFinderDotStyles} value={state.dyFinderDotStyle} onChange={(dyFinderDotStyle) => onChange({ dyFinderDotStyle })} />
          <NumberSetting label="外框线宽" value={state.dyFinderWidth} minValue={2.5} maxValue={4.5} step={0.25}
            describe={(value) => `${value.toFixed(2)}（设计单位）`} onChange={(dyFinderWidth) => onChange({ dyFinderWidth })} />
          <NumberSetting label="外框圆角" value={state.dyFinderRadius} minValue={0} maxValue={9} step={0.5}
            isDisabled={state.dyFinderStyle !== 'rounded'} describe={(value) => state.dyFinderStyle === 'rounded' ? `${value.toFixed(1)}（设计单位）` : '选择圆角方框后可调'} onChange={(dyFinderRadius) => onChange({ dyFinderRadius })} />
          <NumberSetting label="中心点大小" value={state.dyFinderDotRadius} minValue={2} maxValue={3.5} step={0.25}
            describe={(value) => `半径 ${value.toFixed(2)}（设计单位）`} onChange={(dyFinderDotRadius) => onChange({ dyFinderDotRadius })} />
        </div>
      </FieldSection>

      <FieldSection
        title="分区配色与渐变"
        description="各区域默认跟随前景色，播放图标跟随背景色。按需开启独立颜色，码点还可使用双色渐变。"
        icon={<PaintBucket aria-hidden className="size-4" />}
      >
        <div className="grid min-w-0 gap-5 sm:grid-cols-2">
          {regionColors.map(([label, enabledKey, colorKey]) => (
            <div className="grid min-w-0 content-start gap-3" key={colorKey}>
              <Checkbox isSelected={state[enabledKey]} onChange={(value) => onChange({ [enabledKey]: value })}>
                <Checkbox.Content>
                  <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
                  {label}独立配色
                </Checkbox.Content>
              </Checkbox>
              {state[enabledKey] ? <ColorPickerControl label={`${label}颜色`} value={state[colorKey]} onChange={(value) => onChange({ [colorKey]: value })} /> : null}
            </div>
          ))}
        </div>
        <Checkbox isSelected={state.dyUseModuleGradient} onChange={(dyUseModuleGradient) => onChange({ dyUseModuleGradient })}>
          <Checkbox.Content>
            <Checkbox.Control><Checkbox.Indicator /></Checkbox.Control>
            码点双色渐变
          </Checkbox.Content>
          <Description>从码点颜色渐变到结束色；未开启码点独立配色时，从前景色开始。</Description>
        </Checkbox>
        {state.dyUseModuleGradient ? <ColorPickerControl label="码点渐变结束色" value={state.dyModuleGradientTo} onChange={(dyModuleGradientTo) => onChange({ dyModuleGradientTo })} /> : null}
      </FieldSection>
    </>
  );
}
