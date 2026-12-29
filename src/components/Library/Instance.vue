<script setup>
import { ref, computed, watch, onMounted } from 'vue'

const props = defineProps({
    name: { type: String, required: true }
})
const emit = defineEmits(['close', 'renamed', 'duplicated', 'deleted'])

const api = window.electronAPI

const activeTab = ref('General')
const contentTab = ref('Mods')
const contentTabs = ['Mods', 'Packs', 'Shaders']
const kindOf = { Mods: 'mods', Packs: 'packs', Shaders: 'shaders'}

const tabs = [
    { name: 'General', icon: 'fa-solid fa-cube' },
    { name: 'Content', icon: 'fa-solid fa-compass' },
    { name: 'Advanced', icon: 'fa-solid fa-sliders' },
    { name: 'Manage', icon: 'fa-solid fa-ellipsis' }
]

const closing = ref(false)
const currentName = ref(props.name)
const nameInput = ref(props.name)
const ramInput = ref('')
const info = ref({ type: 'Unknown', version: '', created: '00/00/0000'})
const items = ref([])
const loadingItems = ref(false)
const confirmDelete = ref(false)
const status = ref({ text: '', error: false })

const nameChanged = computed(() => {
    const n = nameInput.value.trim()
    return n.length > 0 && n !== currentName.value
})

function say(text, error = false) {
    status.value = { text, error }
}

async function run(fn, okText) {
    try {
        const result = await fn()
        if (okText) say(okText)
        return result
    } catch (err) {
        say(String(err?.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true)
        return undefined
    }
}

function selectTab(tab) {
    activeTab.value = tab
    confirmDelete.value = false
    say('')
}

function close() {
    if (closing.value) return
    closing.value = true
    setTimeout(() => emit('close'), 175)
}

async function loadInfo() {
    const data = await run(() => api.instanceGetInfo(currentName.value))
    if (!data) return
    info.value = data
    ramInput.value = data.ram
}

async function loadItems() {
    if (activeTab.value !== 'Content') return
    loadingItems.value = true
    const list = await run(() => api.instanceListContent(currentName.value, kindOf[contentTab.value]))
    items.value = list ?? []
    loadingItems.value = false
}

async function openFolder() {
    await run(() => api.instanceOpenFolder(currentName.value))
}

async function rename() {
    if (!nameChanged.value) return
    const oldName = currentName.value
    const newName = nameInput.value.trim()
    const result = await run(() => api.instanceRename(oldName, newName), 'Instance renamed.')
    if (result) {
        currentName.value = result
        emit('renamed', oldName, result)
    }
}

async function saveRam() {
    const saved = await run(() => api.instanceSetRam(currentName.value, ramInput.value), 'Memory saved.')
    if (saved) {
        ramInput.value = saved
        info.value.ram = saved
    }
}

async function toggleItem(item) {
    await run(() => api.instanceToggleContent(currentName.value, kindOf[contentTab.value], item.file))
    loadItems()
}

async function removeItem(item) {
    await run(() => api.instanceDeleteContent(currentName.value, kindOf[contentTab.value], item.file))
    loadItems()
}

async function duplicate() {
    const copy = await run(() => api.instanceDuplicate(currentName.value), 'Instance duplicated.')
    if (copy) emit('duplicated', copy)
}

async function deleteInstance() {
    if (!confirmDelete.value) {
        confirmDelete.value = true
        return
    }
    const ok = await run(() => api.instanceDelete(currentName.value))
    if (ok) {
        emit('deleted', currentName.value)
        close()
    }
}

function formatSize(bytes) {
    if (bytes == null) return ''
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

watch([activeTab, contentTab], loadItems)
onMounted(loadInfo)
</script>

<template>
    <div class="overlay" :class="{ closing }" @click="close"></div>

    <div class="InstanceContainer" :class="{ closing }">

        <div class="Sidebar">
            <button
                v-for="tab in tabs"
                :key="tab.name"
                :class="{ active: activeTab === tab.name }"
                @click="selectTab(tab.name)"
            >
                <i :class="tab.icon"></i>
                {{ tab.name }}
            </button>
        </div>

        <div class="Content">
            <div class="Toolbar">
                <div class="MultiTab" v-if="activeTab === 'Content'">
                    <button
                        v-for="t in contentTabs"
                        :key="t"
                        :class="{ selected: contentTab === t }"
                        @click="contentTab = t"
                    >
                        {{ t }}
                    </button>
                </div>

                <button @click="close">Done</button>
            </div>

            <p v-if="status.text" class="Status" :class="{ error: status.error }">{{ status.text }}</p>

            <div class="General" v-if="activeTab === 'General'">
                <div class="Setting">
                    <h2>Instance Name</h2>
                    <p>Rename this instance</p>
                    <input
                        type="text"
                        v-model="nameInput"
                        placeholder="Enter an Instance Name"
                        @keydown.enter="rename"
                    />
                    <button class="Gap" :disabled="!nameChanged" @click="rename">Rename</button>
                </div>

                <div class="Setting">
                    <h2>Instance Folder</h2>
                    <p>Open the folder containing this instance</p>
                    <button @click="openFolder">Open folder</button>
                </div>
            </div>

            <div v-else-if="activeTab === 'Content'">
                <p v-if="loadingItems" class="Hint">Loading…</p>
                <p v-else-if="!items.length" class="Hint">No installed {{ contentTab.toLowerCase() }}</p>

                <div class="ContentList" v-else>
                    <div class="Item" v-for="item in items" :key="item.file" :class="{ off: !item.enabled }">
                        <div class="ItemText">
                            <span class="ItemTitle">{{ item.title }}</span>
                            <span class="ItemMeta">
                                {{ formatSize(item.size) }}<template v-if="!item.enabled"> · Disabled</template>
                            </span>
                        </div>
                        <div class="ItemActions">
                            <button v-if="contentTab !== 'Worlds'" @click="toggleItem(item)">
                                {{ item.enabled ? 'Disable' : 'Enable' }}
                            </button>
                            <button class="danger" @click="removeItem(item)">Remove</button>
                        </div>
                    </div>
                </div>
            </div>

            <div v-else-if="activeTab === 'Advanced'">
                <div class="Setting">
                    <h2>Memory</h2>
                    <p>Set the amount of RAM allocated to this instance. Values too low or high may cause performance issues</p>
                    <input
                        type="text"
                        v-model="ramInput"
                        placeholder="Example: 3G or 1.5G"
                        @keydown.enter="saveRam"
                    />
                    <button class="Gap" @click="saveRam">Save memory</button>
                </div>

                <hr>
                <br>

                <div class="Setting">
                    <h2>Properties</h2>
                    <p>Date Created: {{ info.created }}</p>
                    <p>Type: {{ info.type }}</p>
                    <p>Version: {{ info.version }}</p>
                </div>
            </div>

            <div v-else-if="activeTab === 'Manage'">
                <div class="Setting">
                    <h2>Delete</h2>
                    <p>{{ confirmDelete ? 'This cannot be undone. Click again to confirm.' : 'Permanently delete this instance' }}</p>
                    <button class="danger-solid" @click="deleteInstance">
                        {{ confirmDelete ? 'Confirm delete' : 'Delete' }}
                    </button>
                </div>

                <div class="Setting">
                    <h2>Duplicate</h2>
                    <p>Create a copy of this instance</p>
                    <button @click="duplicate">Duplicate</button>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.InstanceContainer {
    width: min(900px, 90vw);
    height: min(650px, 85vh);

    background-color: rgba(29, 29, 29, 0.1);
    backdrop-filter: blur(12px) saturate(2.5);

    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);

    z-index: 2566;

    border: 1px solid rgba(255, 255, 255, 0.13);
    box-shadow: 0px 0px 0px 1px #000000;
    border-radius: 32px;

    display: flex;
    flex-direction: row;
    overflow: hidden;
    animation: scaleIn 175ms linear;
}

.Sidebar {
    width: 260px;
    min-width: 220px;
    height: 100%;

    background: transparent;
    padding: 16px;
    box-sizing: border-box;
    flex-shrink: 0;

    display: flex;
    flex-direction: column;
    gap: 10px;
}

.Content {
    --pad: 34px;
    flex: 1;
    min-width: 0;
    height: 100%;

    background-color: oklch(from var(--activecolor) calc(l - 0.6) c h);

    padding: var(--pad);
    box-sizing: border-box;

    overflow-y: auto;
    position: relative;
}

.Sidebar button {
    height: 46px;
    width: 100%;
    padding: 0 16px;

    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 14px;

    border: none;
    border-radius: 256px;

    color: white;
    background-color: transparent;

    text-align: left;
    font-size: 14px;
    font-weight: 600;
    user-select: none;

}

.Sidebar button i {
    width: 24px;
    font-size: 20px;
    text-align: center;
    color: white;
}

.Sidebar button:active {
    filter: opacity(0.5);
}

.Sidebar button.active {
    background-color: var(--activecolor, rgba(255, 255, 255, 0.12));
    color: white;
}




.overlay {
    position: fixed;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(1px);
    z-index: 2565;
}


.Toolbar {
    position: sticky;
    top: calc(var(--pad) * -1);
    z-index: 10;

    width: calc(100% + var(--pad) * 2);
    height: 60px;
     margin: calc(var(--pad) * -1) calc(var(--pad) * -1) 24px;
    padding: 0 24px;
    box-sizing: border-box;

    display: flex;
    justify-content: flex-end;
    align-items: center;

    background: rgba(255, 255, 255, 0.048);
    border-bottom: 1px solid rgba(0, 0, 0, 1);
    backdrop-filter: blur(8px) saturate(1.2);
}


.Toolbar button:active {
    filter: brightness(0.8);
}


.InstanceContainer.closing {
    animation: scaleOut 175ms linear;
}


.overlay.closing {
    animation: fadeOut 175ms linear forwards;
}

@keyframes scaleIn {
    from {
        transform: translate(-50%, -50%) scale(0);
        opacity: 0;
    }

    to {
        transform: translate(-50%, -50%) scale(1);
        opacity: 1;
    }
}

@keyframes scaleOut {
    from {
        transform: translate(-50%, -50%) scale(1);
        opacity: 1;
    }

    to {
        transform: translate(-50%, -50%) scale(0);
        opacity: 0;
    }
}

.Centered {
    position: absolute;
    inset: 55px 0 0 0;  
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 32px;
    box-sizing: border-box;
}

.Centered h2,
.Centered p {
    margin: 0;
}

.Centered p {
    margin-top: 8px;
    color: rgba(255, 255, 255, 0.801);
    opacity: 0.5;
    font-size: 14px;
}

.General {
    padding-top: 5px;
     display: grid;
}

input {
    width: 100%;
    height: 45px;
    background: rgba(255, 255, 255, 0.1);
    border: none;
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);
    box-shadow: 0px 4px 11.3px 2px rgba(0, 0, 0, 0.1);
    border-radius: 256px;
    color: white;
    font-size: 16px;
    box-sizing: border-box;
    padding: 10px 15px;
    margin-bottom: 20px;
}

input:active {
    filter: brightness(80%);
}

input:focus {
    outline: none;
    outline: var(--activecolor) 4px solid;
    border-bottom-color: transparent;
}

input::placeholder {
    color: white;
}


p {
    color: white;
    font-weight: 600;
}

.Toolbar button {
    height: 48px;
    color: var(--activecolor);
    font-weight: 700;
    font-size: 17px;
    background: transparent;
    border: none;
    font-family: Inter;
}

.Toolbar button:active {
    opacity: 0.5;
}

.Setting {
    box-sizing: border-box;
    width: 100%;
    flex-shrink: 0;
    height: auto;
    border-radius: 37px;
    padding: 4px;
    margin-bottom: 28px;
}

.Setting:last-child {
    margin-bottom: 0;
}

.Setting h2 {
    margin: 0 0 10px 0;
    font-size: 18px;
    line-height: 1.3;
    user-select: none;
}

.Setting p {
    margin: 0 0 18px 0;
    font-size: 15px;
    line-height: 1.45;
    color: rgba(255, 255, 255, 0.7);
    user-select: none;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}

.Setting button {
        width: 100%;
        height: 40px;
        border-radius: 256px;
        border: none;
        background: var(--activecolor);
        color: white;
        font-weight: 500;
        user-select: none;
        font-family: Inter;
}

.Setting button:active {
        filter: brightness(30%);
    }


.Toolbar .MultiTab {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    height: 100%;

    display: flex;
    align-items: center;
}

.Toolbar .MultiTab button {
    padding: 0 16px;
    height: 35px;
    background: transparent;
    border-radius: 21.5px;
    color: white;
    font-size: 16px;
    font-weight: 700;
    margin-right: 9px;
    border: none;
    filter: none;
    font-family: Inter;
}

.Toolbar .MultiTab button.selected {
    height: 40px;
    background: rgba(255, 255, 255, 0.1);
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);
}

.Toolbar .MultiTab button:active {
    opacity: 45%;
    filter: none;
}

.Toolbar .MultiTab button:last-child {
    margin-right: 0;
}

.Setting input {
    margin-bottom: 0;
    font-family: Inter;
}

hr {
    border: none;
    border-radius: 256px;
    border-top: 2px solid #ffffff33;
}

.Setting button.Gap { margin-top: 12px; }
.Setting button:disabled { opacity: 0.35; pointer-events: none; }
.Setting button.danger-solid { background-color: #db4040; }

.Status {
    margin: 0 0 18px 0;
    font-size: 14px;
    color: rgba(255, 255, 255, 0.8);
}
.Status.error { color: #ff6b6b; }

.Hint {
    color: rgba(255, 255, 255, 0.5);
    font-size: 14px;
    text-align: center;
    margin-top: 40px;
}

.ContentList { display: flex; flex-direction: column; gap: 16px; }

.Item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 20px 20px;
    border-radius: 24px;
    background: rgba(255, 255, 255, 0.06);
}
.Item.off .ItemTitle { opacity: 0.45; text-decoration: line-through; }

.ItemText { display: flex; flex-direction: column; min-width: 0; }
.ItemTitle {
    color: white;
    font-weight: 700;
    font-size: 16px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.ItemMeta { 
    color: rgba(255, 255, 255, 0.5); font-size: 14px; 
}

.ItemActions { 
    display: flex; gap: 12px; flex-shrink: 0; 
}
.ItemActions button {
    height: 44px;
    padding: 0 24px;
    border: none;
    border-radius: 256px;
    background: rgba(255, 255, 255, 0.12);
    color: white;
    font-size: 13px;
    font-weight: 600;
    font-family: Inter;
}

.ItemActions button.danger { 
background: #db4040; 
}
.ItemActions button:active { 
filter: brightness(60%); 
}
</style>
