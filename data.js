'use strict';

/**
 * 戴鼠健身计划 2.0 · 原始五天循环课表与教学视频
 * 原则：每周休息两次（推荐练三休一 + 练二休一，尽量不要连续训练超过 3 天）
 */
const WORKOUT_PLAN = [
  {
    id: 'day1',
    dayLabel: 'Day 1',
    title: '臀腿',
    subtitle: '宽距深蹲 · 箭步蹲 · 有氧与放松',
    warmup: '热身活动',
    exercises: [
      {
        id: 'wide-squat',
        name: '宽距深蹲',
        equipment: '徒手 / 腿子',
        sets: 4,
        target: '15 次',
        restSec: 90,
        afterRestSec: 120,
        afterLabel: '换项休息 120 秒',
        video: 'https://www.bilibili.com/video/BV1BL4y1v7bT?p=1'
      },
      {
        id: 'lunge',
        name: '箭步蹲',
        equipment: '徒手 / 腿子',
        sets: 4,
        target: '12 次 × 双腿',
        restSec: 90,
        afterRestSec: 0,
        afterLabel: '简单放松',
        video: 'https://www.bilibili.com/video/BV1n44y1g7sU/'
      }
    ],
    cardio: {
      title: '有氧',
      detail: '20 分钟以上',
      minutes: 20
    },
    cooldown: '拉伸放松（筋膜枪、静态拉伸等）'
  },
  {
    id: 'day2',
    dayLabel: 'Day 2',
    title: '胸肩背',
    subtitle: '推床俯卧撑 · 坐姿划船 · 有氧与放松',
    warmup: '热身活动',
    exercises: [
      {
        id: 'incline-pushup',
        name: '推床俯卧撑',
        equipment: '床',
        sets: 4,
        target: '15 次',
        restSec: 90,
        afterRestSec: 120,
        afterLabel: '换项休息 120 秒',
        video: 'https://www.bilibili.com/video/BV1cH4y1V7sy/'
      },
      {
        id: 'band-row',
        name: '坐姿划船',
        equipment: '弹力带',
        sets: 4,
        target: '15 次',
        restSec: 90,
        afterRestSec: 0,
        afterLabel: '简单放松',
        video: 'https://www.bilibili.com/video/BV1bv41187Pg/'
      }
    ],
    cardio: {
      title: '有氧',
      detail: '20 分钟以上',
      minutes: 20
    },
    cooldown: '拉伸放松（筋膜枪、静态拉伸等）'
  },
  {
    id: 'day3',
    dayLabel: 'Day 3',
    title: '核心',
    subtitle: '卷腹 · 反向卷腹 · 有氧与放松',
    warmup: '热身活动',
    exercises: [
      {
        id: 'crunch',
        name: '卷腹',
        equipment: '垫子',
        sets: 4,
        target: '12 次',
        restSec: 60,
        afterRestSec: 120,
        afterLabel: '换项休息 120 秒',
        video: 'https://www.bilibili.com/video/BV115411d7MG/'
      },
      {
        id: 'reverse-crunch',
        name: '反向卷腹',
        equipment: '垫子',
        sets: 4,
        target: '15 次',
        restSec: 60,
        afterRestSec: 0,
        afterLabel: '简单放松',
        video: 'https://www.bilibili.com/video/BV1gW4y1r79a/'
      }
    ],
    cardio: {
      title: '有氧',
      detail: '20 分钟以上',
      minutes: 20
    },
    cooldown: '拉伸放松（筋膜枪、静态拉伸等）'
  },
  {
    id: 'day4',
    dayLabel: 'Day 4',
    title: '臀腿',
    subtitle: '单腿硬拉 · 单腿臀桥 · 有氧与放松',
    warmup: '热身活动',
    exercises: [
      {
        id: 'single-leg-rdl',
        name: '单腿硬拉',
        equipment: '徒手 / 腿子',
        sets: 4,
        target: '20 次 × 双腿',
        restSec: 90,
        afterRestSec: 120,
        afterLabel: '换项休息 120 秒',
        video: 'https://www.bilibili.com/video/BV1DF411C7Vj/'
      },
      {
        id: 'single-leg-bridge',
        name: '单腿臀桥',
        equipment: '垫子',
        sets: 4,
        target: '10 次 × 双腿',
        restSec: 90,
        afterRestSec: 0,
        afterLabel: '简单放松',
        video: 'https://www.bilibili.com/video/BV1ys421T7gZ/'
      }
    ],
    cardio: {
      title: '有氧',
      detail: '20 分钟以上',
      minutes: 20
    },
    cooldown: '拉伸放松（筋膜枪、静态拉伸等）'
  },
  {
    id: 'day5',
    dayLabel: 'Day 5',
    title: '心肺',
    subtitle: '自由有氧 35 分钟以上 · 全身拉伸',
    warmup: '热身活动',
    exercises: [],
    cardio: {
      title: '自由有氧',
      detail: '帕梅拉、跳绳、跑步等按心情任选 · 35 分钟以上',
      minutes: 35
    },
    cooldown: '全身拉伸'
  }
];
