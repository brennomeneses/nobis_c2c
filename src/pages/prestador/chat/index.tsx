import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { useParams } from 'react-router-dom';
import { Alert, Button } from 'antd';
import Header from '../../../components/prestador/chat/header';
import Aviso from '../../../components/prestador/chat/aviso';
import Enviar from '../../../components/cliente/chat/enviarMsg';
import Footer from '../../../components/prestador/footer';
import ChatAttachment from '../../../components/chat/attachment';
import { useServiceChat } from '../../../hooks/useServiceChat';
import { displayName, statusLabel } from '../../../chat/serviceChat';
import baseUrl from '../../../components/assets/schemas/baseUrl';
import Finalizar from '../../../components/prestador/chat/finalizar';
import Sugestoes from '../../../components/prestador/chat/sugestoes';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100vh;
`;

const FixedHeader = styled(Header)`
  flex-shrink: 0;
`;

const FixedFooter = styled(Footer)`
  flex-shrink: 0;
`;

const ChatContainer = styled.div`
  width: 80%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  flex-grow: 1;
  overflow-y: auto;
  padding: 10px;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const MessageContainer = styled.div<{ $isSender: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: ${props => props.$isSender ? 'flex-end' : 'flex-start'};
  margin-bottom: 10px;
`;

const MessageBox = styled.div<{ $isSender: boolean }>`
  background-color: ${props => props.$isSender ? '#F0EAFF' : '#f1f0f0'};
  padding: 10px;
  border-radius: 10px;
  max-width: 60%;
  @media (max-width: 768px) { max-width: 90%; }
  word-wrap: break-word;
`;

const SenderName = styled.b`
  margin-bottom: 5px;
`;

const EnviarContainer = styled.div`
  width: 100%;
  box-sizing: border-box;
  flex-shrink: 0;
  background-color: #fff;
  padding: 0 0 50px 0;
  margin: 0 auto;
  margin-bottom: 30px;
  border-top: 1px solid #ddd;

  @media (max-width: 768px) {
    padding: 0 0 30px 0; // Diminui o padding em telas menores
    margin-bottom: 20px;  // Ajusta a margem inferior
  }
`;

export default function Inicio() {
  const { uuid = '' } = useParams();
  const chat = useServiceChat(uuid);
  const [finalizarVisible, setFinalizarVisible] = useState(false);
  const [inputValue, setInputValue] = useState('');
  useEffect(() => { setInputValue(''); }, [uuid]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat.messages]);
  useEffect(() => { if (chat.status !== 'active') setFinalizarVisible(false); }, [chat.status]);
  const fecharChat = () => { if (chat.canManage && chat.status === 'active') setFinalizarVisible(true); };
  const preencherInfo = () => {
    if (chat.canManage && chat.status === 'active' && chat.room?.service) window.location.href = `/servico-finalizado/${chat.room.service.uuid}`;
  };

  return <>
    <Container className="containerChat">
      {chat.room && <FixedHeader onClick={fecharChat} nome={displayName(chat.otherUser)}
        foto={chat.otherUser?.avatar ? `${baseUrl}/uploads/${chat.otherUser.avatar}` : ''}
        status={chat.canManage ? chat.status || '' : ''} uuid={chat.otherUser?.uuid || ''} loggedUserName={chat.ownName} />}
      {chat.loading && <p role="status">Carregando conversa...</p>}
      {chat.error && <Alert type="error" showIcon message={chat.error} action={<Button onClick={() => void chat.refresh()}>Atualizar</Button>} />}
      {chat.socketError && <Alert type="warning" showIcon message={chat.socketError} />}
      {chat.actionError && <Alert type="error" showIcon message={chat.actionError} />}
      {chat.room && chat.status !== 'active' && <Alert type={chat.status === 'pending' ? 'info' : 'warning'} showIcon
        message={statusLabel(chat.status)} style={{ margin: 8 }}
        description={chat.status === 'pending' ? 'Você pode conversar com o cliente antes de aceitar ou recusar o serviço.' : 'O histórico está disponível para consulta.'} />}
      {chat.status === 'pending' && chat.canManage && <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, padding: 8 }}>
        <button className="btnConfirmar" disabled={chat.changingStatus} onClick={() => void chat.changeStatus('active')}>
          {chat.changingStatus ? 'Aguarde...' : 'Aceitar serviço'}
        </button>
        <button className="btnCancelar" disabled={chat.changingStatus} onClick={() => void chat.changeStatus('cancelled')}>Recusar serviço</button>
      </div>}
      {!finalizarVisible ? <>
        <ChatContainer>
          <Aviso />
          {chat.messages.map((item) => <MessageContainer key={item.id} $isSender={item.sender?.uuid === chat.userUuid}>
            <MessageBox $isSender={item.sender?.uuid === chat.userUuid}>
              <SenderName>{displayName(item.sender)}</SenderName>
              {item.filename && <p><ChatAttachment message={item} status={chat.status} /></p>}
              <p>{item.content}</p>
            </MessageBox>
          </MessageContainer>)}
          <div ref={messagesEndRef} />
        </ChatContainer>
        {chat.writable && <Sugestoes onSuggestionClick={setInputValue} />}
        <EnviarContainer>
          {chat.room && <Enviar key={uuid} roomUuid={chat.room.uuid} status={chat.status} disabled={!chat.writable} inputValue={inputValue}
            setInputValue={setInputValue} onPersisted={chat.onPersisted} />}
        </EnviarContainer>
      </> : <Finalizar cancelar={() => setFinalizarVisible(false)} confirmar={preencherInfo} />}
    </Container>
    <FixedFooter />
  </>;
}
