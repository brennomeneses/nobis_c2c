import React from 'react';
import { Card, Col, Row } from 'antd';

const App: React.FC<{ onClick: () => void; disabled?: boolean }> = ({ onClick, disabled }) => (
  <>
    <center><button className="btnConfirmar" onClick={onClick} disabled={disabled}>SOLICITAR SERVIÇO</button></center>
    <br/><br/><br/>
  </>
);

export default App;
