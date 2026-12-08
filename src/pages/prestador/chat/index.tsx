import React, { useEffect, useRef, useState } from 'react';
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
    <div className="containerChat">
      {chat.room && <Header onClick={fecharChat} nome={displayName(chat.otherUser)}
        foto={chat.otherUser?.avatar ? `${baseUrl}/uploads/${chat.otherUser.avatar}` : ''}
        status={chat.canManage ? chat.status || '' : ''} uuid={chat.otherUser?.uuid || ''} loggedUserName={chat.ownName} />}
      {chat.loading && <p role="status">Carregando conversa...</p>}
      {chat.error && <Alert type="error" showIcon message={chat.error} action={<Button onClick={() => void chat.refresh()}>Atualizar</Button>} />}
      {chat.socketError && <Alert type="warning" showIcon message={chat.socketError} />}
      {chat.actionError && <Alert type="error" showIcon message={chat.actionError} />}
      {chat.room && chat.status !== 'active' && <Alert type={chat.status === 'pending' ? 'info' : 'warning'} showIcon
        message={statusLabel(chat.status)} className="chatStatus"
        description={chat.status === 'pending' ? 'Você pode conversar com o cliente antes de aceitar ou recusar o serviço.' : 'O histórico está disponível para consulta.'} />}
      {chat.status === 'pending' && chat.canManage && <div className="chatActions">
        <button className="btnConfirmar" disabled={chat.changingStatus} onClick={() => void chat.changeStatus('active')}>
          {chat.changingStatus ? 'Aguarde...' : 'Aceitar serviço'}
        </button>
        <button className="btnCancelar" disabled={chat.changingStatus} onClick={() => void chat.changeStatus('cancelled')}>Recusar serviço</button>
      </div>}
      {!finalizarVisible ? <>
        <div className="chatHistory">
          <Aviso />
          {chat.messages.map((item) => <div key={item.id} className={item.sender?.uuid === chat.userUuid ? 'chatMessage chatMessageOwn' : 'chatMessage'}>
            <div className="chatBubble">
              <b className="chatSender">{displayName(item.sender)}</b>
              {item.filename && <p><ChatAttachment message={item} status={chat.status} /></p>}
              <p>{item.content}</p>
            </div>
          </div>)}
          <div ref={messagesEndRef} />
        </div>
        {chat.writable && <Sugestoes onSuggestionClick={setInputValue} />}
        <div className="chatComposer">
          {chat.room && <Enviar key={uuid} roomUuid={chat.room.uuid} status={chat.status} disabled={!chat.writable} inputValue={inputValue}
            setInputValue={setInputValue} onPersisted={chat.onPersisted} />}
        </div>
      </> : <Finalizar cancelar={() => setFinalizarVisible(false)} confirmar={preencherInfo} />}
    </div>
    <Footer />
  </>;
}
