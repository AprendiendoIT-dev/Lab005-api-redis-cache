const express = require('express');
const { createClient } = require('redis');

const app = express();
const PORT = 3000;

// Configuración del cliente de Redis
const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.error('Redis Error:', err));

// Simulación de consulta pesada a Base de Datos (3 segundos)
const consultarBaseDeDatos = (productoId) => {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        id: productoId,
        nombre: `Servidor Dedicado Enterprise #${productoId}`,
        precio: 1499.99,
        stock: 12,
        generadoEn: new Date().toISOString()
      });
    }, 3000);
  });
};

app.get('/productos/:id', async (req, res) => {
  const start = performance.now();
  const { id } = req.params;
  const cacheKey = `producto:${id}`;

  try {
    // 1. Buscar en Redis primero (Cache Hit)
    const cachedData = await redisClient.get(cacheKey);

    if (cachedData) {
      const duration = (performance.now() - start).toFixed(2);
      return res.json({
        origen: 'REDIS_CACHE (HIT)',
        tiempoRespuesta: `${duration} ms`,
        datos: JSON.parse(cachedData)
      });
    }

    // 2. Si no está en caché, ir a la BD lenta (Cache Miss)
    const dbData = await consultarBaseDeDatos(id);

    // 3. Guardar en Redis con expiración (TTL) de 30 segundos
    await redisClient.setEx(cacheKey, 30, JSON.stringify(dbData));

    const duration = (performance.now() - start).toFixed(2);
    return res.json({
      origen: 'BASE_DE_DATOS (MISS)',
      tiempoRespuesta: `${duration} ms`,
      datos: dbData
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Ruta extra para limpiar caché manualmente
app.delete('/cache/:id', async (req, res) => {
  await redisClient.del(`producto:${req.params.id}`);
  res.json({ mensaje: `Caché invalidada para producto ${req.params.id}` });
});

(async () => {
  await redisClient.connect();
  app.listen(PORT, () => {
    console.log(`API corriendo en http://localhost:${PORT}`);
  });
})();