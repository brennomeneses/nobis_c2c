import React, { useState, useRef } from 'react';
import { Button, Card, Modal, message } from 'antd';
import { StarFilled } from '@ant-design/icons';
import { changeServiceStatus, isUuid } from '../../../chat/serviceChat';

const App: React.FC<{ foto: string, nome: string, nota: number, serviceUUID: string, chatroomUUID: string }> = ({ foto, nome, nota, serviceUUID, chatroomUUID }) => {
  const authToken = localStorage.getItem('authToken');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const [refused, setRefused] = useState(false);
  const inFlight = useRef(false);

  const showModal = () => {
    setIsModalOpen(true);
  };

  const handleOk = () => {
    setIsModalOpen(false);
  };

  const handleCancel = () => {
    setIsModalOpen(false);
  };

  const handleServiceAction = async (status: 'active' | 'cancelled') => {
    if (inFlight.current) return;
    inFlight.current = true;
    setChanging(true);
    try {
      await changeServiceStatus(serviceUUID, status, authToken);
      setIsModalOpen(false);
      if (status === 'active' && isUuid(chatroomUUID)) window.location.href = `/chat/${chatroomUUID}`;
      else setRefused(true);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      inFlight.current = false;
      setChanging(false);
    }
  };

  if (refused) return null;
  return (
    <>
      <Card bordered={true} onClick={showModal} style={{ cursor: "pointer" }}>
        <center>
          <div className="solicitacoes">
            <img src={foto} className='fotoSolicitacao' alt="Prestador" />
            <h3>{nome}</h3>
            <div className='rating'><StarFilled />{nota}</div>
          </div>

          <p>Cliente gostaria de <br /> solicitar um serviço.</p>
          <sup style={{ backgroundColor: "rgb(210, 191, 246)", borderRadius: "5%" }}>Clique para ver mais informações.</sup>
        </center>
      </Card>

      <Modal centered open={isModalOpen} onOk={handleOk} onCancel={handleCancel} footer={false}>
        <center>
          <div className="solicitacoes">
            <img src={foto} className='fotoSolicitacao' alt="Prestador" />
            <h3>{nome}</h3>
            <div className='rating'><StarFilled />{nota}</div>
          </div>

          <p>Cliente gostaria de entrar em <br /> contato para solicitar um serviço</p>

          <br />

          <Button block disabled={changing || !isUuid(chatroomUUID)} onClick={() => {
            window.location.href = `/chat/${chatroomUUID}`;
          }} style={{ color: '#4C3779', marginBottom: 16 }}>Conversar com o cliente</Button>
          <button disabled={changing} className="btnConfirmar" onClick={() => handleServiceAction('active')}>{changing ? 'Aguarde...' : 'Aceitar'}</button>
          <br /><br />
          <button disabled={changing} className="btnCancelar" onClick={() => handleServiceAction('cancelled')}>Rejeitar</button>

          <br />
        </center>
      </Modal>
    </>
  );
};

export default App;
