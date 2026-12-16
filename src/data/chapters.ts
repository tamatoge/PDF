import { ChapterPreset } from '../types';

export const BLUE_CHART_CHAPTERS: ChapterPreset[] = [
  {
    id: 'ch-1',
    title: '第1章: 関数と極限の基礎',
    subtitle: '表紙・公式まとめ・分数関数・無理関数・逆関数・合成関数',
    startPage: 1,
    endPage: 50,
    badge: 'p.1 - p.50 (50頁)',
    description: '基本公式まとめから、分数関数・無理関数・逆関数および合成関数のグラフと基本性質'
  },
  {
    id: 'ch-2',
    title: '第2章: 数列の極限と関数の極限',
    subtitle: '数列の収束・発散・はさみうちの原理・無限等比級数・三角関数の極限',
    startPage: 51,
    endPage: 100,
    badge: 'p.51 - p.100 (50頁)',
    description: '数列の極限計算、漸化式と極限、関数の連続性、重要極限 lim (sin x)/x = 1 の応用'
  },
  {
    id: 'ch-3',
    title: '第3章: 微分法（計算と技法）',
    subtitle: '導関数の定義・積・商の微分・合成関数・逆関数・三角/指数/対数関数の微分',
    startPage: 101,
    endPage: 150,
    badge: 'p.101 - p.150 (50頁)',
    description: 'あらゆる関数の導関数の求め方、対数微分法、高次導関数、媒介変数表示の微分法'
  },
  {
    id: 'ch-4',
    title: '第4章: 微分法の応用',
    subtitle: '接線・法線・平均値の定理・増減表・極値・変曲点・グラフの凹凸・最大最小',
    startPage: 151,
    endPage: 200,
    badge: 'p.151 - p.200 (50頁)',
    description: 'グラフの描画手法、漸近線の求め方、方程式・不等式への応用、速度と加速度'
  },
  {
    id: 'ch-5',
    title: '第5章: 不定積分と定積分の計算',
    subtitle: '基本公式・置換積分法・部分積分法・分数関数の積分・定積分の性質',
    startPage: 201,
    endPage: 250,
    badge: 'p.201 - p.250 (50頁)',
    description: '置換・部分積分の王道テクニック、三角関数の積分、偶関数・奇関数、漸化式と定積分'
  },
  {
    id: 'ch-6',
    title: '第6章: 積分法の応用（面積・体積）',
    subtitle: '面積計算・空間図形の体積・回転体の体積・曲線の長さ・道のり',
    startPage: 251,
    endPage: 300,
    badge: 'p.251 - p.300 (50頁)',
    description: '媒介変数表示と面積、x軸・y軸まわりの回転体体積、バウムクーヘン分割、曲線の長さ'
  },
  {
    id: 'ch-7',
    title: '第7章: 複素数平面・式と曲線（数学C）',
    subtitle: '複素数の極形式・ド・モアブルの定理・円と直線・二次曲線（放物線・楕円・双曲線）',
    startPage: 301,
    endPage: 325,
    badge: 'p.301 - p.325 (25頁)',
    description: '複素数平面における回転と軌跡、極座標・極方程式、二次曲線の焦点と準線、総合演習'
  }
];
