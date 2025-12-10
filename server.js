// server.js (Código Completo con Cálculo de Tiempo Agregado Dinámico)
const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware para parsear JSON y servir archivos estáticos (incluyendo logos)
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname))); 

// --- Constantes de Tiempo ---
const HALF_TIME_SECONDS = 45 * 60; // 2700 segundos (Límite 1T)
const FULL_TIME_SECONDS = 90 * 60; // 5400 segundos (Límite 2T)

// --- 1. Variables de Estado Globales ---

let marcadorData = {
    local_nombre: 'Equipo Local',
    local_siglas: 'EQL',
    local_logo: 'default_local.png', 
    local_goles: 0,
    
    visitante_nombre: 'Equipo Visitante',
    visitante_siglas: 'EQV',
    visitante_logo: 'default_visitante.png', 
    visitante_goles: 0,
    
    tiempo: '00:00', 
    tiempo_agregado: 0, // 0 = no visible, > 0 = visible (segundos excedentes)
    periodo: '1T'
};

let timerState = {
    isRunning: false,
    startTime: 0,
    elapsedSeconds: 0,
    intervalId: null
};

// --- 2. Funciones del Temporizador ---

function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

// Función que detiene el timer y guarda el tiempo transcurrido
function stopTimer() {
    if (timerState.isRunning) {
        timerState.isRunning = false;
        
        // Calcula el tiempo transcurrido desde que se inició y lo añade a elapsedSeconds
        const secondsSinceStart = Math.floor((Date.now() - timerState.startTime) / 1000);
        timerState.elapsedSeconds += secondsSinceStart;
        
        console.log('Temporizador Detenido manualmente.');
    }
}

// Función principal que calcula el tiempo y aplica la lógica de tiempo agregado
function runTimer() {
    let totalSeconds;
    let limitSeconds = 0;
    
    // Determinar el límite según el periodo actual
    if (marcadorData.periodo === '1T') {
        limitSeconds = HALF_TIME_SECONDS; // 2700
    } else if (marcadorData.periodo === '2T') {
        limitSeconds = FULL_TIME_SECONDS; // 5400
    }

    if (timerState.isRunning) {
        const secondsSinceStart = Math.floor((Date.now() - timerState.startTime) / 1000);
        totalSeconds = timerState.elapsedSeconds + secondsSinceStart;
        
        // --- LÓGICA DE TIEMPO AGREGADO AUTOMÁTICO (Visual) ---
        // El reloj NO se detiene. Calcula el excedente si pasa el límite.
        if (limitSeconds > 0 && totalSeconds > limitSeconds) {
            
            // Calculamos los segundos excedentes
            const excedenteSeconds = totalSeconds - limitSeconds;
            
            // Guardamos los segundos excedentes en tiempo_agregado para que se muestren en el +X
            marcadorData.tiempo_agregado = excedenteSeconds;
            
            // Opcional: Si quieres que el reloj principal solo muestre 45:00 o 90:00
            // const tiempoBase = limitSeconds;
            // marcadorData.tiempo = formatTime(tiempoBase);

        } else {
            // Si estamos por debajo del límite, o si el período no es 1T/2T, el tiempo agregado es 0
            marcadorData.tiempo_agregado = 0; 
        }

    } else {
        totalSeconds = timerState.elapsedSeconds;
        // Cuando está detenido, tiempo_agregado se lee desde el formulario
    }
    
    // El formato del reloj principal muestra el tiempo real transcurrido (a menos que se sobreescriba arriba)
    marcadorData.tiempo = formatTime(totalSeconds);
}

function startTimer() {
    if (!timerState.isRunning) {
        timerState.isRunning = true;
        timerState.startTime = Date.now(); 
        if (!timerState.intervalId) {
            timerState.intervalId = setInterval(runTimer, 1000);
        }
        console.log('Temporizador Iniciado');
    }
}

function resetTimer() {
    stopTimer(); 
    timerState.elapsedSeconds = 0;
    timerState.isRunning = false; 
    runTimer();
    console.log('Temporizador Reseteado');
}


// --- 3. API Endpoints ---

// 1. API para LEER (GET)
app.get('/api/marcador-actual', (req, res) => {
    runTimer(); 
    res.json(marcadorData);
});

// 2. API para CONTROLAR EL TIEMPO (POST)
app.post('/api/timer-control', (req, res) => {
    const { action } = req.body; 
    if (action === 'start') {
        startTimer();
    } else if (action === 'stop') {
        stopTimer();
        runTimer(); 
    } else if (action === 'reset') {
        resetTimer();
    } else {
        return res.status(400).json({ error: 'Acción de tiempo no válida.' });
    }
    res.status(200).json({ data: marcadorData, timer_status: timerState.isRunning ? 'running' : 'stopped' });
});

// 3. API para CONTROL RÁPIDO DE GOLES (POST)
app.post('/api/quick-goal-control', (req, res) => {
    const { team, operation } = req.body; 
    let goalKey = `${team}_goles`;
    
    if (marcadorData.hasOwnProperty(goalKey)) {
        if (operation === 'add') {
            marcadorData[goalKey]++;
        } else if (operation === 'subtract') {
            if (marcadorData[goalKey] > 0) {
                marcadorData[goalKey]--;
            } else {
                return res.status(200).json({ message: `No se puede restar de 0 goles para ${team}.`, data: marcadorData });
            }
        } else {
            return res.status(400).json({ error: 'Operación de gol no válida.' });
        }
        console.log(`Marcador: ${marcadorData.local_goles} - ${marcadorData.visitante_goles}`);
        res.status(200).json({ data: marcadorData });
    } else {
        return res.status(400).json({ error: 'Equipo no válido.' });
    }
});

// 4. API para ACTUALIZAR MARCADOR COMPLETO (POST)
app.post('/api/actualizar-marcador', (req, res) => {
    
    const wasRunning = timerState.isRunning;

    // Lógica para AJUSTAR el Tiempo Manualmente (SOLO si 'tiempo' está en el body)
    if (req.body.tiempo !== undefined) { 
        
        console.log(`AJUSTE DE TIEMPO MANUAL DETECTADO: Formulario=${req.body.tiempo}`);
        
        if (wasRunning) {
             stopTimer();
        }
        
        const [minutes, seconds] = req.body.tiempo.split(':').map(Number);
        const totalSeconds = (minutes * 60) + seconds;
        
        timerState.elapsedSeconds = totalSeconds;
        runTimer(); 
        
        if (wasRunning) {
            startTimer();
        }
    }
    
    delete req.body.tiempo; 
    
    // Actualizar el resto de campos (incluyendo el tiempo_agregado si se envió manualmente)
    marcadorData = { ...marcadorData, ...req.body };
    console.log('Marcador actualizado (vía formulario):', marcadorData);
    res.status(200).json({ message: 'Datos actualizados con éxito', data: marcadorData });
});

// 5. API para Intercambio de Equipos (SWAP)
app.post('/api/swap-teams', (req, res) => {
    [marcadorData.local_nombre, marcadorData.visitante_nombre] = [marcadorData.visitante_nombre, marcadorData.local_nombre];
    [marcadorData.local_siglas, marcadorData.visitante_siglas] = [marcadorData.visitante_siglas, marcadorData.local_siglas];
    [marcadorData.local_logo, marcadorData.visitante_logo] = [marcadorData.visitante_logo, marcadorData.local_logo];
    [marcadorData.local_goles, marcadorData.visitante_goles] = [marcadorData.visitante_goles, marcadorData.local_goles];
    
    console.log('Intercambio de equipos realizado.');
    res.status(200).json({ data: marcadorData });
});


// --- 4. Iniciar Servidor ---
app.listen(PORT, () => {
    console.log(`Servidor iniciado en http://localhost:${PORT}`);
    console.log(`  - Controlador: http://localhost:${PORT}/controlador.html`);
    console.log(`  - Salida OBS: http://localhost:${PORT}/marcador.html`);
    
    if (!timerState.intervalId) {
        timerState.intervalId = setInterval(runTimer, 1000); 
    }
});