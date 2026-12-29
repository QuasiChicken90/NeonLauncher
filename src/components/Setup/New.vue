<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import video from '../../assets/new.mp4'

const stops = [0, 5, 11, 21, 27, 34, 36]

const videoRef = ref(null)
const step = ref(0)
const paused = ref(false)
const ratio = ref(16 / 9)
const slide = computed(() => slides[step.value])

const slides = [
    { heading: 'Welcome', subheading: 'Follow the quick tour of Neon Launcher' },
    { heading: 'Launch The game', subheading: 'Select a created instance in Library, then click play' },
    { heading: 'Install your favourite mods', subheading: 'Install any mod, resource pack or shader available on Modrinth in the Explore tab' },
    { heading: 'Preview Worlds', subheading: 'See your worlds fast, right in the launcher' },
    { heading: 'Configure instances', subheading: 'Manage content and change settings in the edit menu' },
    { heading: 'Customise Neon Launcher', subheading: 'Set a theme you like, and more' },
    { heading: 'All finished', subheading: 'To start, login in the top right' }
]

let frame = null

function stopWatching() {
    cancelAnimationFrame(frame)
}

function pauseHere() {
    stopWatching()
    videoRef.value.pause()
    paused.value = true
}

function watchTime() {
    const el = videoRef.value
    if (!el) return

    if (el.currentTime >= stops[step.value]) {
        pauseHere()
        el.currentTime = stops[step.value]
        return
    }
    frame = requestAnimationFrame(watchTime)
}

function onPlay() {
    stopWatching()
    paused.value = false
    watchTime()
}

function next() {
    if (step.value === stops.length - 1) {
        completesetup()
        return
    }
    step.value++
    paused.value = false
    videoRef.value.play()
}

function fitVideo() {
    const el = videoRef.value
    if (el.videoWidth && el.videoHeight) {
        ratio.value = el.videoWidth / el.videoHeight
    }
}

function completesetup() {
    window.location.reload()
}

onBeforeUnmount(stopWatching)
</script>

<template>
    <div class="New">
        <div class="Window" :style="{ '--ratio': ratio }">
            <video
                ref="videoRef"
                class="BackgroundVideo"
                autoplay
                muted
                playsinline
                @loadedmetadata="fitVideo"
                @play="onPlay"
                @ended="pauseHere"
            >
                <source :src="video" type="video/mp4">
            </video>
        <div class="TextOverlay">
            <h1>{{ slide.heading }}</h1>
            <h3>{{ slide.subheading }}</h3>
        </div>

            <div class="ToolbarBottom">
                <button class="skip" @click="completesetup">Skip All</button>
                <button :disabled="!paused" @click="next">Next</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.TextOverlay {
    position: absolute;
    left: 0;
    bottom: 32px;
    z-index: 999;
    max-width: calc(100% - 300px);
    padding: 0 50px 24px;
    box-sizing: border-box;
    user-select: none;
    user-select: none;
    text-shadow: 0 2px 12px rgba(0, 0, 0, 0.7), 0 1px 3px rgba(0, 0, 0, 0.8);
}

.TextOverlay h1 {
    color: white;
    font-family: Inter;
    font-weight: 900;
    margin: 0 0 6px;
}

.TextOverlay h3 {
    color: white;
    font-family: Inter;
    font-weight: 600;
    margin: 0;
}

.ToolbarBottom {
    width: 98%;
    height: 90px;
    position: absolute;
    bottom: 0;
    z-index: 1;
    display: flex;
    flex-direction: row;
    flex-wrap: nowrap;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
}

.Window {
    width: min(80vw, calc(90vh * var(--ratio)));
    aspect-ratio: var(--ratio);
    position: relative;
    background-color: #0f0f0f;
    border-top: 1px solid color-mix(in srgb, var(--activecolor) 15%, transparent);
    border-bottom: 1px solid color-mix(in srgb, var(--activecolor) 30%, transparent);
    box-shadow: 0 0 0 1px black;
    border-radius: 24px;
    overflow: hidden;
}

.New {
    background: linear-gradient(180deg, #000000 20%, rgba(0, 0, 0, 0.1) 100%);
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: 30000;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 4px;
    backdrop-filter: blur(4px);
}

button {
    height: 50px;
    width: 120px;
    background: rgba(0, 0, 0, 0.2);
    border-width: 1px 0px;
    border-style: solid;
    border-color: color-mix(in srgb, var(--activecolor) 30%, transparent);
    backdrop-filter: blur(12.5px) saturate(130%);
    border-radius: 256px;
    color: white;
    font-weight: 600;
    font-size: 16px;
    transition: scale 300ms cubic-bezier(.34, 1.56, .64, 1), opacity 200ms;
}

button.skip {
    background: none;
    border-style: none;
}

button:hover:not(:disabled) {
    scale: 1.1;
}

button:active:not(:disabled) {
    background: color-mix(in srgb, var(--activecolor) 100%, transparent);
    backdrop-filter: blur(12.5px) saturate(250%);
    scale: 1.0;
}

button:disabled {
    opacity: 0.4;
}

.BackgroundVideo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: 0;
}
</style>
