<script setup>
import { ref, provide, nextTick, onBeforeUnmount } from 'vue'

const visible = ref(false)
const position = ref({ left: '0px', top: '0px' })
const menu = ref(null)
let busy = false
let listeners = null

async function open(event) {
    event.preventDefault()
    close()
    visible.value = true
    listenForDismiss()

    await nextTick()
    if (!menu.value) return

    position.value = {
        left: place(event.clientX, menu.value.offsetWidth, window.innerWidth),
        top: place(event.clientY, menu.value.offsetHeight, window.innerHeight),
    }
    menu.value.focus({ preventScroll: true })
}

function place(cursor, size, limit) {
    const start = cursor + size > limit ? cursor - size : cursor
    return `${Math.max(8, start)}px`
}

function listenForDismiss() {
    listeners = new AbortController()
    const options = { signal: listeners.signal }
    const capture = { ...options, capture: true }

    document.addEventListener('pointerdown', (e) => {
        if (!menu.value?.contains(e.target)) close()
    }, capture)
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') close()
    }, options)
    window.addEventListener('scroll', close, capture)
    window.addEventListener('resize', close, options)
    window.addEventListener('blur', close, options)
}

function close() {
    visible.value = false
    busy = false
    listeners?.abort()
}

function lock() {
    if (busy) return false
    busy = true
    return true
}

onBeforeUnmount(close)
provide('contextMenu', { close, lock })
defineExpose({ open, close })
</script>

<template>
    <div v-if="$slots.trigger" class="ContextMenuTrigger" @contextmenu="open">
        <slot name="trigger" />
    </div>

    <Teleport to="body">
        <div
            v-if="visible"
            ref="menu"
            class="ContextMenuList"
            :style="position"
            tabindex="-1"
            @contextmenu.prevent
        >
            <slot />
        </div>
    </Teleport>
</template>

<style scoped>
.ContextMenuTrigger {
    display: contents;
}

.ContextMenuList {
    position: fixed;
    z-index: 1000;

    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 200px;
    padding: 12px;
    gap: 8px;
    outline: none;

    background: color-mix(in srgb, var(--activecolor) 10%, transparent);
    border-block: 0.85px solid color-mix(in srgb, var(--activecolor) 30%, transparent);
    border-radius: 20px;
    box-shadow:
        0 0 0 0.856149px rgba(0, 0, 0, 0.32),
        0.856149px 2.56845px 7.79095px 0.856149px rgba(0, 0, 0, 0.43);
    backdrop-filter: blur(8px) saturate(1.2);
    transition: scale 300ms cubic-bezier(.34, 1.56, .64, 1);
}

.ContextMenuList:hover {
    scale: 1.02;
}

.ContextMenuList:active {
    scale: 1;
}
</style>
