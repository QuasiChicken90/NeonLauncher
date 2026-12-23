<script setup>
import { ref, onMounted } from 'vue'
import AlertBasic from '../components/Interface/AlertBasic.vue'

import background_1 from '../assets/1.png'
import background_2 from '../assets/2.png'
import background_3 from '../assets/3.png'
import background_4 from '../assets/4.png'
import background_5 from '../assets/5.png'
import background_6 from '../assets/6.png'

const storage = ref("Calculating...")
const alert_notloggedin = ref(false)
const whatsNew = ref("Loading...")

async function logout() {
    const login = await window.electronAPI.authenticate_isloggedin()
    if (login == true) {
        window.electronAPI.fs_rmfile("Library/Config/account.json")
        window.location.reload()
    } else {
        alert_notloggedin.value = true;
    }

}

async function openlibrary() {
    await window.electronAPI.opendir()
}

async function applyTheme(num) {
    await window.electronAPI.launcher_settheme(num)
    window.location.reload()
}

onMounted(async () => {
try {
        const updateURL =
            "https://raw.githubusercontent.com/QuasiChicken90/NeonLauncher/refs/heads/main/Updates/1.0.0-Beta_9.txt";

        const response = await fetch(updateURL);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const updateInfo = await response.text();
        whatsNew.value = updateInfo;
    } catch (err) {
        console.error("Failed to load update information:", err);
        whatsNew.value = "Unable to load update information. Check back later.";
    }

    try {
        const gb = await window.electronAPI.fs_getusedstorage()
        storage.value = `${gb.toFixed(2)} GB`
    } catch (err) {
        console.error(err)
        storage.value = "Unavailable"
    }
})

</script>

<template> 

        <AlertBasic
        v-if="alert_notloggedin"
        title="Not logged in"
        description="You can't logout because you didn't login yet. Go to Play to login"
        @close="alert_notloggedin = false"
    />
    
    <div class="Settings">
        <div class="Setting">
            <h2>Storage Used</h2>
            <p>Total Instance & Tools storage: {{ storage }}</p>
        </div>

        <div class="Setting">
            <h2>Logout</h2>
            <p>Logout of current account</p>
            <button @click="logout()" style="background-color: #db4040;">Logout</button>
        </div>

        <div class="Setting">
            <h2>Library</h2>
            <p>View instances and other data</p>
            <button @click="openlibrary()">Open Library</button>
        </div>

    <div class="Setting">
        <h2>Theme</h2>
        <p>Select a theme by clicking on one</p>

        <div class="SettingHGroup">
            <img draggable="false" :src="background_1" @click="applyTheme(1)">
            <img draggable="false" :src="background_2" @click="applyTheme(2)">
            <img draggable="false" :src="background_3" @click="applyTheme(3)">
            <img draggable="false" :src="background_4" @click="applyTheme(4)">
            <img draggable="false" :src="background_5" @click="applyTheme(5)">
            <img draggable="false" :src="background_6" @click="applyTheme(6)">
        </div>
    </div>

        <div class="Setting">
            <h2>Whats New in this version</h2>
            <p>{{ whatsNew}}</p>
        </div>

        <div class="Setting">
            <h2>Credits</h2>
            <p>
                Backgrounds:
                <br>
                <br>
                https://unsplash.com/photos/deep-blue-and-purple-flowing-shapes-_nWaeTF6qo0
                <br>
                https://unsplash.com/photos/purple-hills-with-gradient-sky-S4MjllDvauE
                <br>
                https://unsplash.com/photos/abstract-colorful-light-streak-on-dark-background-w6tttE65NqQ
                <br>
                https://unsplash.com/photos/background-pattern-_-YFg4TyC-U
                <br>
                https://unsplash.com/photos/a-blurry-photo-of-a-black-and-green-background-RmMCdS-Nh74
                <br>
                <br>
                Libraries & Software:

                <br>
                <br>

                https://github.com/thoughts-on-things/vantage-mc
                <br>
                https://docs.modrinth.com/api/
                <br>
                
                <br>

            </p>
        </div>

    </div>
    
</template>


<style scoped>

.SettingHGroup img {
    width: 220px;
    height: auto;
    user-select: none;
}

.SettingHGroup img:active {
    filter: brightness(0.6);
}

.SettingHGroup {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: flex-start;
  align-items: stretch;
  align-content: stretch;
  gap: 8px;
}

.Settings {
    box-sizing: border-box;
    margin: 0;
    padding: 16px;
    width: 100%;
    height: 100vh;
    z-index: 2;
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    justify-content: flex-start;
    align-items: center;
    gap: 14px;

    overflow-y: auto;
    overflow-x: hidden;
}

.Setting {
    box-sizing: border-box;
    width: 70%;
    flex-shrink: 0;
    height: auto;

    background: rgba(0, 0, 0, 0.3);
    border-radius: 37px;
    padding: 24px;
    border-width: 1px 0;
    border-style: solid;
    border-color: color-mix(in srgb, var(--activecolor) 20%, transparent);
    backdrop-filter: blur(12px) saturate(120%);
}


    h2 {
        margin: 0 0 12px 0;
        font-size: 18px;
        user-select: none;
    }

    p {
        margin: 0 0 20px 0;
        color: rgba(255, 255, 255, 0.7);
        user-select: none;
         white-space: pre-wrap;
    overflow-wrap: anywhere;
    }

    button {
        width: 100%;
        height: 40px;
        border-radius: 256px;
        border: none;
        background: var(--activecolor);
        color: white;
        font-weight: 500;
        user-select: none;
        font-family: 'Inter', sans-serif;
    }

    button:active {
        scale: 1;
        filter: brightness(30%);
    }

</style>
