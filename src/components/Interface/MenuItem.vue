<script setup>
import { ref, inject } from 'vue'

const props = defineProps({
    action: { type: Function, required: true },
})

const menu = inject('contextMenu')
const blinking = ref(false)

function select() {
    if (menu.lock()) blinking.value = true
}

function finish() {
    blinking.value = false
    menu.close()
    props.action()
}
</script>

<template>
    <button
        type="button"
        :class="{ blink: blinking }"
        @mouseup="select"
        @click="$event.detail === 0 && select()"
        @animationend="finish"
    >
        <slot />
    </button>
</template>

<style scoped>
button {
    width: 100%;
    height: 32px;
    flex-shrink: 0;
    background-color: transparent;
    border: none;
    color: white;
    font-family: Inter, sans-serif;
    font-weight: 600;
    border-radius: 10px;
    user-select: none;
    text-align: left;
    padding-left: 12px;
}

button:hover,
button:focus-visible {
    background-color: var(--activecolor, #0a84ff);
}

button.blink {
    animation: blink 0.1s steps(1);
}

@keyframes blink {
    0% { background-color: transparent; }
    100% { background-color: var(--activecolor, #0a84ff); }
}
</style>
