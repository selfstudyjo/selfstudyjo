<script setup lang="ts">
// ?stage=episode&set=<topic>  — one sample episode on the given topic's set.
import EpisodePlayer from '@/components/languages/EpisodePlayer.vue';
import { fromDialogue } from '@/utils/episode';
const params = new URLSearchParams(location.search);
const topic = params.get('set') || 'food';
const words = [
    { id: 'apple', topic, emoji: '🍎', image: '', text: { en: 'apple', ar: 'تفاحة' } },
    { id: 'bread', topic, emoji: '🍞', image: '', text: { en: 'bread', ar: 'خبز' } },
    { id: 'tea', topic, emoji: '🍵', image: '', text: { en: 'tea', ar: 'شاي' } },
];
const ep = fromDialogue('A morning together', topic, 'preview:' + topic, [
    { speaker: 'A', text: 'Good morning! Come in, come in.', translation: 'صباح الخير! تفضل بالدخول.' },
    { speaker: 'B', text: 'Thanks. I am really hungry today.', translation: 'شكرًا. أنا جائع جدًا اليوم.' },
    { speaker: 'A', text: 'Let me get you something. Here is an apple.', translation: 'دعني أحضر لك شيئًا. هذه تفاحة.' },
    { speaker: 'B', text: 'Thank you so much.', translation: 'شكرًا جزيلًا.' },
    { speaker: 'A', text: 'Do you want some tea as well?', translation: 'هل تريد بعض الشاي أيضًا؟' },
    { speaker: 'B', text: 'Yes please, that would be lovely.', translation: 'نعم من فضلك، سيكون ذلك رائعًا.' },
    { speaker: 'A', text: 'Let us sit down and talk.', translation: 'لنجلس ونتحدث.' },
    { speaker: 'B', text: 'Good idea. This bread is fresh.', translation: 'فكرة جيدة. هذا الخبز طازج.' },
    { speaker: 'A', text: 'See you tomorrow!', translation: 'أراك غدًا!' },
], words as any, 'en');
</script>
<template>
  <EpisodePlayer :episode="ep" target="en" native="ar" dir-target="ltr" dir-native="rtl" :autoplay="params.get('play') === '1'" @close="() => {}" />
</template>
