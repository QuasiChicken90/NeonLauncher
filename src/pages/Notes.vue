<script setup>
import { ref, computed, onMounted } from 'vue'
import Toolbar from '../components/Notes/Toolbar.vue'
import ContextMenu from '../components/Interface/ContextMenu.vue'
import MenuItem from '../components/Interface/MenuItem.vue'

const currentTab = ref('notes')
const screenshots = ref([])
const notes = ref([])

const search = ref('')

const filteredNotes = computed(() => {
  const query = search.value.toLowerCase()

  return notes.value.filter(note =>
    [note.title, note.noteText, note.dateCreated].some(field =>
      field.toLowerCase().includes(query)
    )
  )
})

async function loadNotes() {
  const list = await window.electronAPI.noteList()
  notes.value = list.sort((a, b) => b.dateCreated.localeCompare(a.dateCreated))
}

async function createNote(title, text) {
  await window.electronAPI.noteCreate(title, text)
  await loadNotes()
}

async function deleteNote(id) {
  await window.electronAPI.noteDelete(id)
  await loadNotes()
}

async function onCreated({ title, text }) {
  await createNote(title, text)
}

async function copyText(text) {
  await navigator.clipboard.writeText(text)
}

onMounted(async () => {
  screenshots.value = await window.electronAPI.getScreenshots()
  await loadNotes()
})
</script>

<template>
  <Toolbar v-model="currentTab" v-model:search="search" @created="onCreated" />

  <div class="Notes">
<div v-if="currentTab === 'notes'" class="NotesGrid">
  <ContextMenu v-for="note in filteredNotes" :key="note.id">
    <template #trigger>
      <div class="Note">
        <h2>{{ note.title }}</h2>
        <p>{{ note.noteText }}</p>
        <p class="date">{{ note.dateCreated }}</p>
      </div>
    </template>

    <MenuItem :action="() => copyText(note.noteText)">Copy text</MenuItem>
    <MenuItem :action="() => deleteNote(note.id)">Delete Note</MenuItem>
  </ContextMenu>
</div>

    <div v-if="currentTab === 'screenshots'" class="ScreenshotGrid">
      <img draggable="false"
        v-for="shot in screenshots"
        :key="shot.path"
        :src="shot.url"
        :alt="`${shot.instance} - ${shot.name}`"
        loading="lazy"
      />
    </div>
  </div>
</template>


<style scoped>

.ScreenshotGrid {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    align-items: flex-start;
    width: 100%;
}

.ScreenshotGrid img {
    height: 180px;
    width: auto;
    max-width: 100%;
    object-fit: contain;
    border-radius: 6px;
    transition: scale 300ms cubic-bezier(.34, 1.56, .64, 1);
}

.ScreenshotGrid img:hover {
    scale: 1.02;
}

.ScreenshotGrid img:active {
    filter: brightness(0.5);
    scale: 1;
}


.Notes {
    width: 100%;
    height: 100vh;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 100px 32px 32px 116px;
    box-sizing: border-box;
}

.NotesGrid {
    columns: 300px;      
    column-gap: 16px;
    width: 100%;
}

.Note {
    width: 100%;          
    min-height: 100px;
    height: fit-content;
    break-inside: avoid;     
    margin-bottom: 16px;  
    border: 1px solid rgba(255, 255, 255, 0.151);
    background-color: rgba(0, 0, 0, 0.1);
    border-radius: 24px;
    padding: 24px;
    box-sizing: border-box;
    border-width: 1px 0px;
    border-style: solid;
    border-color: rgba(255, 255, 255, 0.15);
    box-shadow: 0px 4px 10.2px rgba(0, 0, 0, 0.2);
    backdrop-filter: blur(24px) saturate(120%);
}


.Note:active {
    filter: brightness(0.9);
}

.Note p {
    color: white;
    white-space: pre-wrap;
    overflow-wrap: anywhere;    
}


.Note h2 {
    user-select: none;
    overflow-wrap: anywhere;
}

.Note .date {
    opacity: 0.7;
    user-select: none;
}

</style>
