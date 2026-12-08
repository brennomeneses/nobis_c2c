import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { useParams } from 'react-router-dom';
import { Alert, Button } from 'antd';
import Header from '../../../components/cliente/chat/header';
import Aviso from '../../../components/cliente/chat/aviso';
import Enviar from '../../../components/cliente/chat/enviarMsg';
import Footer from '../../../components/cliente/footer';
import ChatAttachment from '../../../components/chat/attachment';
import { useServiceChat } from '../../../hooks/useServiceChat';
import { displayName, statusLabel } from '../../../chat/serviceChat';
import baseUrl from '../../../components/assets/schemas/baseUrl';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 90vh;
`;

const FixedHeader = styled(Header)`
  flex-shrink: 0;
`;

const FixedFooter = styled(Footer)`
  flex-shrink: 0;
`;

const ChatContainer = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 10px;
  overflow-y: auto;
  background-color: #ffffff;

  @media (max-width: 768px) {
    padding: 5px;
  }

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
  max-width: 80%;
  word-wrap: break-word;

  @media (max-width: 768px) {
    max-width: 90%;
  }
`;

const SenderName = styled.b`
  margin-bottom: 5px;
`;

const EnviarContainer = styled.div`
  flex-shrink: 0;
  background-color: #fff;
  padding: 10px;
  border-top: 1px solid #ddd;
`;

export default function Inicio() {
  const { uuid = '' } = useParams();
  const chat = useServiceChat(uuid);
  const [inputValue, setInputValue] = useState('');
  useEffect(() => { setInputValue(''); }, [uuid]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat.messages]);

  return <>
    <Container className="containerChat">
      {chat.room && <FixedHeader nome={displayName(chat.otherUser)}
        foto={chat.otherUser?.avatar ? `${baseUrl}/uploads/${chat.otherUser.avatar}` : ''} loggedUserName={chat.ownName} />}
      {chat.loading && <p role="status">Carregando conversa...</p>}
      {chat.error && <Alert type="error" showIcon message={chat.error} action={<Button onClick={() => void chat.refresh()}>Atualizar</Button>} />}
      {chat.socketError && <Alert type="warning" showIcon message={chat.socketError} />}
      {chat.room && chat.status !== 'active' && <Alert type={chat.status === 'pending' ? 'info' : 'warning'} showIcon
        message={statusLabel(chat.status)} style={{ margin: 8 }}
        description={chat.status === 'pending' ? 'Você pode conversar com o prestador antes da aceitação do serviço.' : 'O histórico está disponível para consulta.'} />}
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
      <EnviarContainer>
        {chat.room && <Enviar key={uuid} roomUuid={chat.room.uuid} status={chat.status} disabled={!chat.writable} inputValue={inputValue}
          setInputValue={setInputValue} onPersisted={chat.onPersisted} />}
      </EnviarContainer>
    </Container>
    <FixedFooter />
  </>;
}
