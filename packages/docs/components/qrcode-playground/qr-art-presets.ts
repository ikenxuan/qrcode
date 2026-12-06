import type { ArtPresetKey, PresetStyle } from './types';

interface ArtPreset {
  value: ArtPresetKey;
  label: string;
  description: string;
  style: Partial<PresetStyle>;
}

// 用形状、排列和定位角建立风格差异，每种方案都能继续自由组合。
export const qrArtPresets: ArtPreset[] = [
  {
    value: 'diamond-cut', label: '菱钻切面', description: '菱形码点、八角切面外框和菱钻内点，冷紫色的几何珠宝。',
    style: { dotType: 'diamond', dotColor: '#30356c', dotGradientTo: '#682b69', cornerSquareType: 'cut', cornerDotType: 'diamond', cornerSquareColor: '#30356c', cornerDotColor: '#682b69', backgroundColor: '#f8f5ff' },
  },
  {
    value: 'bauhaus', label: '包豪斯拼贴', description: '独立圆角砖块、靛蓝外框与朱红内点，像一张微型几何海报。',
    style: { dotType: 'mosaic', dotScale: 0.96, dotRoundness: 0.35, dotColor: '#253558', dotGradientTo: '#8b3f2f', cornerSquareType: 'rounded', cornerDotType: 'rounded', cornerSquareColor: '#253558', cornerDotColor: '#a33424', backgroundColor: '#faf3df' },
  },
  {
    value: 'vinyl', label: '黑胶节拍', description: '横向胶囊条纹与黑色唱片般的定位圆环，适合音乐与展览。',
    style: { dotType: 'stripe', dotScale: 1, dotRoundness: 1, dotColor: '#222127', useDotGradient: false, cornerSquareType: 'dot', cornerDotType: 'dot', cornerSquareColor: '#222127', cornerDotColor: '#854832', backgroundColor: '#f8f3e9' },
  },
  {
    value: 'indigo-weave', label: '靛蓝编织', description: '横竖短条交替铺陈，缝线定位框与十字内点构成织物肌理。',
    style: { dotType: 'woven', dotScale: 0.96, dotRoundness: 0.3, dotColor: '#293c6a', dotGradientTo: '#5c346f', cornerSquareType: 'stitched', cornerDotType: 'cross', cornerSquareColor: '#293c6a', cornerDotColor: '#5c346f', backgroundColor: '#f5f4fb' },
  },
  {
    value: 'copper-circuit', label: '青铜电路', description: '相邻节点以细线连通，切角定位框像电路板上的焊盘。',
    style: { dotType: 'circuit', dotScale: 1, dotRoundness: 0.3, dotColor: '#1b514b', dotGradientTo: '#79502d', cornerSquareType: 'cut', cornerDotType: 'rounded', cornerSquareColor: '#1b514b', cornerDotColor: '#79502d', backgroundColor: '#f0f7ef' },
  },
  {
    value: 'plum-petal', label: '梅影花瓣', description: '每个码点开成四瓣小花，叶形定位角搭配梅紫渐变。',
    style: { dotType: 'petal', dotScale: 0.96, dotRoundness: 0.8, dotColor: '#6d254e', dotGradientTo: '#8c3557', cornerSquareType: 'leaf', cornerDotType: 'leaf', cornerSquareColor: '#6d254e', cornerDotColor: '#8c3557', backgroundColor: '#fff5f8' },
  },
  {
    value: 'cross-stitch', label: '十字织绣', description: '十字针脚与缝线外框，深红配暖白，像一方小小的刺绣。',
    style: { dotType: 'cross', dotScale: 0.96, dotRoundness: 0.7, dotColor: '#7b293c', dotGradientTo: '#65324e', cornerSquareType: 'stitched', cornerDotType: 'cross', cornerSquareColor: '#7b293c', cornerDotColor: '#65324e', backgroundColor: '#fff8ee' },
  },
  {
    value: 'honeycomb', label: '蜂巢琥珀', description: '蜂巢六边形码点与八角定位外框，墨棕到琥珀的暖色切面。',
    style: { dotType: 'hexagon', dotScale: 0.96, dotColor: '#50351f', dotGradientTo: '#85501e', cornerSquareType: 'cut', cornerDotType: 'diamond', cornerSquareColor: '#50351f', cornerDotColor: '#85501e', backgroundColor: '#fff8e9' },
  },
  {
    value: 'pearl-orbit', label: '珍珠星轨', description: '圆珠以细丝相连，圆环和星形内点相呼应，像一幅珠串星图。',
    style: { dotType: 'beads', dotScale: 1, dotRoundness: 0.6, dotColor: '#28355f', dotGradientTo: '#713b68', cornerSquareType: 'dot', cornerDotType: 'star', cornerSquareColor: '#28355f', cornerDotColor: '#713b68', backgroundColor: '#f7f5ff' },
  },
  {
    value: 'starlight', label: '星芒海报', description: '满版五角星与星形内点，午夜蓝配莓紫，适合演出和活动卡片。',
    style: { dotType: 'star', dotScale: 1, dotRoundness: 0.8, dotColor: '#303363', dotGradientTo: '#753758', cornerSquareType: 'rounded', cornerDotType: 'star', cornerSquareColor: '#303363', cornerDotColor: '#753758', backgroundColor: '#fff7ed' },
  },
  {
    value: 'bamboo', label: '竹叶青', description: '叶片交替朝向，三处叶形定位角延续植物轮廓，墨绿配竹纸白。',
    style: { dotType: 'leaf', dotScale: 0.96, dotRoundness: 0.9, dotColor: '#205344', dotGradientTo: '#53632c', cornerSquareType: 'leaf', cornerDotType: 'leaf', cornerSquareColor: '#205344', cornerDotColor: '#53632c', backgroundColor: '#f6f8ec' },
  },
  {
    value: 'snowflake', label: '雪花银蓝', description: '四角星芒点阵与菱形内点，蓝灰渐变留出雪花般的呼吸感。',
    style: { dotType: 'sparkle', dotScale: 1, dotRoundness: 0.8, dotColor: '#264c6a', dotGradientTo: '#50517c', cornerSquareType: 'classy', cornerDotType: 'diamond', cornerSquareColor: '#264c6a', cornerDotColor: '#50517c', backgroundColor: '#f2f8ff' },
  },
];
