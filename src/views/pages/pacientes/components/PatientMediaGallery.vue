<script setup>
import PatientGalleryWorkspace from './PatientGalleryWorkspace.vue'
defineProps({ patientId: { type: String, default: '' } })
</script>
<template><PatientGalleryWorkspace :patient-id="patientId" /></template>
