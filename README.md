# Río Pinto Coach v4.1.003

PWA móvil para acompañar el plan MTB hacia el Desafío Río Pinto 2027.

## Funciones
- Plan completo de 48 semanas.
- Selección y persistencia de semana y día.
- Preparación por etapas.
- Entrenador interactivo con cronómetro de etapa y tiempo acumulado.
- Alternancia entre tiempo de etapa y tiempo restante.
- Progreso de etapa y de sesión.
- Pausa, continuación, finalización y configuración.
- Rangos de pulsaciones objetivo calculados desde la FC máxima.
- Modo demostración de métricas en tiempo real.
- Instalación PWA, funcionamiento offline y compatibilidad con GitHub Pages.

## Probar localmente
No abrir `index.html` directamente. Servir la carpeta mediante HTTP:

```bash
python -m http.server 8000
```

Luego abrir `http://localhost:8000`.

## Publicar en GitHub Pages
Subir el contenido de esta carpeta a la rama publicada por GitHub Pages. Todos los recursos usan rutas relativas.

## Nota sobre sensores
En esta versión las métricas instantáneas y acumulativas permanecen con guiones hasta activar **Modo demostración**. La integración real con GPS y sensores Bluetooth se incorporará en versiones posteriores.
