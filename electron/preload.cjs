const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

const subscribe = (channel) => (callback) => {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

const subscribeAll = (channel) => (callback) => {
  const listener = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('electronAPI', {
  authenticate: invoke('authenticate_login'),
  authenticate_isloggedin: invoke('authenticate_isloggedin'),

  getjsondata: invoke('getjsondata'),

  fs_rmdirtree: invoke('fs_rmdirtree'),
  fs_rmfile: invoke('fs_rmfile'),
  fs_getusedstorage: invoke('fs_getusedstorage'),

  opendir: invoke('opendir'),
  library_getinstancedata: invoke('library_getinstancedata'),
  library_createinstance: invoke('library_createinstance'),
  library_selectinstance: invoke('library_selectinstance'),
  
  install_resource: invoke('install_resource'),
  launch_instance: invoke('launch_instance'),
  onDownloadProgress: subscribe('instance:progress'),
  onInstanceError: subscribeAll('instance:error'),
  onInstanceClose: subscribeAll('instance:close'),

  launcher_newuser: invoke('launcher_newuser'),
  launcher_settheme: invoke('launcher_settheme'),
  launcher_gettheme: invoke('launcher_gettheme'),
  launcher_setopacity: invoke('launcher_setopacity'),
  launcher_getopacity: invoke('launcher_getopacity'),

  update_download: invoke('update_download'),
  onUpdateProgress: subscribe('update:progress'),

  getScreenshots: invoke('library_getscreenshots'),

  noteCreate: invoke('note_create'),
  noteDelete: invoke('note_delete'),
  noteList: invoke('note_list'),

  instanceGetInfo: invoke('instance_getinfo'),
  instanceOpenFolder: invoke('instance_openfolder'),
  instanceSetRam: invoke('instance_setram'),
  instanceRename: invoke('instance_rename'),
  instanceDuplicate: invoke('instance_duplicate'),
  instanceDelete: invoke('instance_delete'),
  instanceListContent: invoke('instance_listcontent'),
  instanceToggleContent: invoke('instance_togglecontent'),
  instanceDeleteContent: invoke('instance_deletecontent'),
  instance_listworlds: invoke('instance_listworlds'),

  vantage_open: invoke('vantage_open'),

  get_arch: invoke('get_arch'),
});
