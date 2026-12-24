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
const ep = fromDialogue('At the kitchen table', topic, 'preview:' + topic, [
    { speaker: 'A', text: 'Good morning! Would you like some tea?', translation: 'صباح الخير! هل تريد بعض الشاي؟' },
    { speaker: 'B', text: 'Yes, please. And can I have an apple?', translation: 'نعم من فضلك. وهل يمكنني أخذ تفاحة؟' },
    { speaker: 'A', text: 'Of course. There is fresh bread too.', translation: 'بالتأكيد. يوجد خبز طازج أيضًا.' },
    { speaker: 'B', text: 'Thank you, that sounds great.', translation: 'شكرًا، هذا رائع.' },
], words as any, 'en');
</script>
<template>
  <EpisodePlayer :episode="ep" target="en" native="ar" dir-target="ltr" dir-native="rtl" :autoplay="params.get('play') === '1'" @close="() => {}" />
</template>
