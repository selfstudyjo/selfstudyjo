<template>
  <!--
    THE HARDWARE STUDIO: the 3D hardware workbench on its own, the way the
    Network Simulator and the Self-Driving Studio have a studio beside their
    labs. Underneath is app 11's `hardware-studio` record - unpublished, marked
    as a workspace, with no tasks - so the student gets a SAVED bench (devices,
    loose parts arranged on the mat), the Hardware Console and the AI tutor,
    and nothing is graded or recorded as progress. The graded hardware labs
    stay in /labs.
  -->
  <LabWorkspace lab-id="hardware-studio" playground />
</template>

<script setup lang="ts">
import LabWorkspace from '@/views/LabWorkspace.vue';
</script>
