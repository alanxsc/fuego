#!/bin/bash
# Corre un comando de a uno por vez entre varios ejecutores, para no saturar la máquina.
# Uso: herramientas/turno.sh <comando...>
turno="$(dirname "$0")/../resultados/.turno"
mkdir -p "$(dirname "$turno")"
until mkdir "$turno" 2>/dev/null; do
  # Un turno de más de 12 minutos quedó huérfano: lo dejó un proceso que se cortó.
  [ -n "$(find "$turno" -maxdepth 0 -mmin +12 2>/dev/null)" ] && rmdir "$turno" 2>/dev/null
  sleep 1
done
trap 'rmdir "$turno" 2>/dev/null' EXIT
"$@"
