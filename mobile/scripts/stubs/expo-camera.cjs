'use strict';

const React = require('react');

function CameraView(props) {
  const { children, ...resto } = props ?? {};
  return React.createElement('camera-view', resto, children);
}

const permissaoConcedida = {
  canAskAgain: true,
  expires: 'never',
  granted: true,
  status: 'granted',
};

async function requestPermission() {
  return permissaoConcedida;
}

async function getPermission() {
  return permissaoConcedida;
}

function useCameraPermissions() {
  return [permissaoConcedida, requestPermission, getPermission];
}

module.exports = { CameraView, useCameraPermissions };
