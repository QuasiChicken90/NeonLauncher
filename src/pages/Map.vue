<script setup>
import { ref, onMounted } from 'vue'

const WebViewHeadingText = "Select your world to preview it here"
const WebViewSubHeadingText = "To see other worlds, select a different instance in your Library."
const worlds = ref([])
const selectedWorld = ref(null)

const formatSize = (bytes) => `${(bytes / 1024 ** 3).toFixed(2)}G`
const formatDate = (ms) => (ms ? new Date(ms).toLocaleDateString() : 'Never')

const instanceName = ref(null)
const mapUrl = ref(null)
const mapStatus = ref('')
let latestClick = 0

async function selectWorld(world) {
    const click = ++latestClick
    selectedWorld.value = world
    mapUrl.value = null
    mapStatus.value = `Loading ${world.title}...`

    try {
        const url = await window.electronAPI.vantage_open(instanceName.value, world.file)
        if (click === latestClick) mapUrl.value = url
    } catch (err) {
        if (click === latestClick) mapStatus.value = err.message + " Note: Only worlds above 1.18 work"
    }
}

onMounted(async () => {
    const instances = await window.electronAPI.library_getinstancedata()
    const selected = Object.values(instances).find((instance) => instance.selected)

    if (selected) {
        worlds.value = await window.electronAPI.instance_listworlds(selected.name)
        instanceName.value = selected.name
    }
})

</script>



<template> 

    <div class="SplitViewContainer">

        <div class="MapSelector">
            <!-- <div class="Toolbar">
                <input type="text" name="" id="" placeholder="Search Worlds">
            </div> -->

            <div
    v-for="world in worlds"
    :key="world.file"
    class="World"
    :class="{ selected: selectedWorld?.file === world.file }"
    @click="selectWorld(world)"
>
    <img :src="world.icon || 'idk'" alt="">

    <div class="WorldDescription">
        <h2>{{ world.title }}</h2>
        <h4>{{ formatSize(world.size) }}</h4>
        <p>Last Played: {{ formatDate(world.modified) }}</p>
    </div>
</div>

        </div>

<div class="MapWebView">
    <iframe v-if="mapUrl" :key="selectedWorld.file" :src="mapUrl"></iframe>

    <template v-else>
        <h1>{{ selectedWorld ? mapStatus : WebViewHeadingText }}</h1>
        <h3>{{ WebViewSubHeadingText }}</h3>
    </template>
</div>

    </div>


    
</template>

<style scoped>
.SplitViewContainer {
    display: flex;
flex-direction: row;
justify-content: center;
align-items: center;
padding: 10px;
gap: 24px;
width: calc(100% - 128px);
height: calc(100% - 20px);
background-color: transparent;
position: absolute;
right: 0;
resize: horizontal;
}

.MapSelector {
    height: 100%;
    width: 400px;
    border: 1px solid rgba(255, 255, 255, 0.151);
    background-color: rgba(0, 0, 0, 0.1);
    border-radius: 32px;
    box-sizing: border-box;
    border-width: 1px 0px;
    border-style: solid;
    border-color: rgba(255, 255, 255, 0.15);
    box-shadow: 0px 4px 10.2px rgba(0, 0, 0, 0.2);
    backdrop-filter: blur(24px) saturate(120%);

    resize: horizontal;
    overflow: auto;
    flex-shrink: 0;
    min-width: 280px;
    max-width: calc(100% - 444px);
    padding: 16px;
}

.MapWebView {
    height: 100%;
    background-color: rgba(0, 0, 0, 0.3);
    backdrop-filter: blur(60px) saturate(1.5);
    flex: 1;
    border-radius: 32px;

    display: flex;
    flex-direction: column;
    justify-content: center;
}

.MapWebView h1, h3 {
    color: white;
    text-align: center;
    margin-top: 0px;
    user-select: none;
}

.MapWebView h3 {
    color: rgba(255, 255, 255, 0.7);
}

.Toolbar {
    width: 100%;
    height: 40px;
    top: 0;
    position: sticky;
    z-index: 1000;
      display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  justify-content: flex-end;
  align-items: center;
  box-sizing: border-box;
}

.Toolbar button {
        height: 48px;
    padding-left: 16px;
    padding-right: 16px;
    box-sizing: border-box;
    border-width: 1px 0px;
    border-style: solid;
    border-color: rgba(255, 255, 255, 0.2);
    border-radius: 32px;
    color: white;
    font-weight: 700;
    transition:
        scale 300ms cubic-bezier(.34, 1.56, .64, 1),
        filter 150ms ease;
    background: var(--activecolor);
    backdrop-filter: blur(32px) saturate(1.3);
}

.Toolbar button:hover {
    scale: 1.2;
    background: var(--activecolor);
}

.Toolbar button:active {
        opacity: 25%;
    scale: 1.1;
    filter: blur(2px) saturate(150%);
}

.Toolbar i {
    font-size: 24px;
}

.World {
    width: 100%;
    background-color: transparent;
    border-radius: 16px;
     display: flex;
  flex-direction: row;
  flex-wrap: nowrap;
  justify-content: flex-start;
  align-items: center;
  box-sizing: border-box;
  user-select: none;
  margin-top: 8px;
  padding: 12px;
  gap: 16px;
}

.World:active {
    filter: opacity(0.4);
    background: color-mix(in srgb, var(--activecolor) 30%, transparent);
}

.World img {
    width: 64px;
    height: 64px;
    border-radius: 8px;
}

.World h2 {
    color: white;
    margin: 0;
    font-size: 20px;
}

.World h4 {
    color: rgba(255, 255, 255, 0.7);
    margin: 0;
    font-size: 16px;
}

.World p {
    color: rgba(255, 255, 255, 0.5);
    margin: 0;
}

.World.selected {
    background-color: var(--activecolor);
}

.MapWebView iframe {
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 32px;
}

</style>
