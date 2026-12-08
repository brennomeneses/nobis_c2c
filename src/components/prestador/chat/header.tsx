import React, { useState } from 'react';
import { Button, ConfigProvider, Modal, Form, Input, Tooltip } from 'antd';
import { CheckCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';

const App: React.FC<{ nome: string; foto: string; onClick: () => void; status: string; uuid: string; loggedUserName: string }> = ({ nome, foto, onClick, status, uuid, loggedUserName }) => {
  const [isModalVisible, setIsModalVisible] = useState(false);

  // Função para processar o nome
  const formatName = (fullName: string) => {
    const nameParts = fullName.split(' ');
    if (nameParts.length > 2) {
      return `${nameParts[0]} ${nameParts[nameParts.length - 1]}`;
    }
    return fullName;
  };

  // Funções para abrir e fechar o modal
  const showModal = () => {
    setIsModalVisible(true);
  };

  const handleCancel = () => {
    setIsModalVisible(false);
  };

  return (
    <ConfigProvider
      theme={{
        components: {
          Button: {
            defaultBorderColor: "#4C3779",
            defaultColor: "#4C3779",
            defaultHoverBorderColor: "#4C3779",
            defaultHoverColor: "#4C3779",
            defaultHoverBg: "#f5f0ff"
          },
        },
      }}
    >
      <>
        <div className="chatHeader">
          <Link to={`/cliente/${uuid}`} className="chatPeer">
            <div className="chatIdentity">
              <div className="chatHeaderImg">
                <img src={foto} className="chatHeaderImgSize" alt={`${nome}'s avatar`} />
              </div>
              <div className="chatHeaderName">
                <h2 className="chatHeaderNameText">{formatName(nome)}</h2>
              </div>
            </div>
          </Link>

          <div className="chatHeaderActions">
            {status === 'active' && (
              <div onClick={onClick}>
                <Button size='large'><CheckCircleOutlined /> Finalizar serviço</Button>
              </div>
            )}

            {/* Botão de denúncia */}
            <Tooltip title="Reportar Comportamento Suspeito">
              <Button
                className="reportBtn"
                danger
                size='large'
                type="default"
                icon={<WarningOutlined />}
                onClick={showModal} // Chama o modal ao clicar
              >
                Reportar Usuário
              </Button>
            </Tooltip>
          </div>

          
        </div>

        {/* Modal de Report */}
        <Modal
          centered
          title="Reportar Usuário"
          visible={isModalVisible}
          onCancel={handleCancel}
          footer={null}
        >
          {/* Formulário para enviar a denúncia */}
          <Form
            action="https://formsubmit.co/marinacbraga@hotmail.com"
            method="POST"
            layout="vertical"
          >
            {/* Campos ocultos com os nomes */}
            <input type="hidden" name="loggedUserName" value={loggedUserName} />
            <Form.Item label="Usuário reportado" required>
              <Input name="reportedUserName" value={nome} readOnly />
            </Form.Item>
            <Form.Item label="Motivo da Denúncia" required>
              <Input.TextArea name="reportReason" rows={4} placeholder="Descreva o motivo da denúncia" required />
            </Form.Item>
            <Button type="primary" htmlType="submit">
              Enviar Denúncia
            </Button>
          </Form>
        </Modal>

      </>
    </ConfigProvider>
  );
};

export default App;