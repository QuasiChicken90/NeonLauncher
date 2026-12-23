
<script setup>
import { ref } from 'vue'

</script>

<template>

    <div class="Toolbar">
    </div>
</template>

<style scoped>
.Toolbar {
    position: absolute;
    top: 0;
    width: 100%;
    height: 70px;
    z-index: 256;
    display: flex;
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.54) 0%, rgba(0, 0, 0, 0) 100%);
    align-items: center;
    justify-content: flex-end;
    box-sizing: border-box;
    padding-right: 20px;
}

.Toolbar button {
    padding: 0 16px;
    height: 40px;
    background: transparent;
    border-radius: 21.5px;
    color: white;
    font-size: 16px;
    font-weight: 700;
    margin-right: 9px;
    border: none;


    padding-left: 16px;
    padding-right: 16px;

    box-sizing: border-box;
    border-width: 1px 0px;
    border-style: solid;
    border-color: rgba(255, 255, 255, 0.2);
    backdrop-filter: blur(32px);
    border-radius: 32px;
    color: white;
    font-weight: 700;
    transition:
        scale 300ms cubic-bezier(.34, 1.56, .64, 1),
        filter 150ms ease;
    background: rgba(255, 255, 255, 0.096);
}

.Toolbar button.selected {
    height: 40px;
    background: rgba(255, 255, 255, 0.1);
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
i {
    color: white;
    font-size: 16px;
    margin-right: 4px;
}

.search {
    position: absolute;
    left: 100px;
    width: 40%;
    height: 35px;
    display: flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.1);
    border-radius: 14px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);
    box-shadow: 0px 4px 11.3px 2px rgba(0, 0, 0, 0.1);
}

.search i {
    margin-left: 14px;
    color: white;
}

.search input {
    flex: 1;
    height: 100%;
    border: none;
    outline: none;
    background: transparent;
    color: white;
    padding-left: 10px;
}

.search input:active {
    filter: brightness(80%);
}

.search input::placeholder {
    color: rgba(255, 255, 255, 0.7);
    font-weight: 600;
    font-family: 'Inter';
}

.search:focus-within {
    outline: 3px solid var(--activecolor);
}

.Toolbar button.create {
    margin-right: 0;
}

.Toolbar button.create.hidden {
    visibility: hidden;
    pointer-events: none;
}
</style>
